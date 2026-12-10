#include "trackbuddy/storage/mysql_repositories.hpp"

#include <cstdlib>
#include <memory>
#include <stdexcept>
#include <unordered_set>

namespace trackbuddy {
namespace storage {
namespace {

struct ResultDeleter {
  void operator()(MYSQL_RES *res) const noexcept {
    if (res)
      mysql_free_result(res);
  }
};
using ResultPtr = std::unique_ptr<MYSQL_RES, ResultDeleter>;

std::string escape_sql(MySqlConnection &conn, const std::string &input) {
  std::string out(input.size() * 2 + 1, '\0');
  const unsigned long written =
      mysql_real_escape_string(conn.handle(), &out[0], input.data(),
                               static_cast<unsigned long>(input.size()));
  out.resize(written);
  return out;
}

std::string escape_like(const std::string &input) {
  std::string out;
  out.reserve(input.size() * 2);
  for (char ch : input) {
    if (ch == '!' || ch == '%' || ch == '_') {
      out.push_back('!');
    }
    out.push_back(ch);
  }
  return out;
}

ResultPtr query_result(MySqlConnection &conn, const std::string &sql) {
  conn.execute(sql);
  MYSQL_RES *raw = mysql_store_result(conn.handle());
  if (!raw && mysql_field_count(conn.handle()) > 0) {
    throw std::runtime_error(std::string("mysql_store_result() failed: ") +
                             mysql_error(conn.handle()));
  }
  return ResultPtr(raw);
}

std::string category_to_string(GroupCategory cat) {
  switch (cat) {
  case GroupCategory::Trips:
    return "Trips";
  case GroupCategory::Home:
    return "Home";
  case GroupCategory::Friends:
    return "Friends";
  case GroupCategory::Events:
    return "Events";
  }
  return "Friends";
}

GroupCategory string_to_category(const char *raw) {
  if (!raw)
    return GroupCategory::Friends;
  const std::string s(raw);
  if (s == "Trips")
    return GroupCategory::Trips;
  if (s == "Home")
    return GroupCategory::Home;
  if (s == "Events")
    return GroupCategory::Events;
  return GroupCategory::Friends;
}

std::string split_type_to_string(SplitType st) {
  switch (st) {
  case SplitType::Equal:
    return "EQUAL";
  case SplitType::Exact:
    return "EXACT";
  case SplitType::Percent:
    return "PERCENT";
  }
  return "EQUAL";
}

SplitType string_to_split_type(const char *raw) {
  if (!raw)
    return SplitType::Equal;
  const std::string s(raw);
  if (s == "EXACT")
    return SplitType::Exact;
  if (s == "PERCENT")
    return SplitType::Percent;
  return SplitType::Equal;
}

std::string settlement_status_to_string(SettlementStatus st) {
  return st == SettlementStatus::Pending ? "PENDING" : "SETTLED";
}

SettlementStatus string_to_settlement_status(const char *raw) {
  if (raw && std::string(raw) == "PENDING")
    return SettlementStatus::Pending;
  return SettlementStatus::Settled;
}

std::string group_status_to_string(GroupStatus st) {
  return st == GroupStatus::Settled ? "SETTLED" : "ACTIVE";
}

GroupStatus string_to_group_status(const char *raw) {
  if (raw && std::string(raw) == "SETTLED")
    return GroupStatus::Settled;
  return GroupStatus::Active;
}

std::uint64_t parse_u64(const char *raw) {
  return raw ? std::strtoull(raw, nullptr, 10) : 0;
}

std::int64_t parse_i64(const char *raw) {
  return raw ? std::strtoll(raw, nullptr, 10) : 0;
}

std::vector<UserId> fetch_group_members(MySqlConnection &conn,
                                        GroupId group_id) {
  const std::string sql =
      "SELECT user_id FROM group_members WHERE group_id = " +
      std::to_string(group_id) + " ORDER BY joined_at ASC";
  ResultPtr res = query_result(conn, sql);
  std::vector<UserId> members;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    members.push_back(parse_u64(row[0]));
  }
  return members;
}

std::vector<SplitShare> fetch_expense_splits(MySqlConnection &conn,
                                             ExpenseId expense_id) {
  const std::string sql = "SELECT user_id, share_cents, percentage_bps FROM "
                          "expense_splits WHERE expense_id = " +
                          std::to_string(expense_id) + " ORDER BY id ASC";
  ResultPtr res = query_result(conn, sql);
  std::vector<SplitShare> splits;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    SplitShare s;
    s.user_id = parse_u64(row[0]);
    s.share_cents = parse_i64(row[1]);
    s.percentage_bps =
        row[2] ? static_cast<std::uint32_t>(std::strtoul(row[2], nullptr, 10))
               : 0;
    splits.push_back(s);
  }
  return splits;
}

} // namespace

// -----------------------------------------------------------------------------
// MySqlUserRepository
// -----------------------------------------------------------------------------
UserId MySqlUserRepository::create_user(const std::string &name,
                                        const std::string &email,
                                        const std::string &password_hash,
                                        const std::string &default_currency,
                                        Cents monthly_budget_cents) {
  MySqlStatement stmt(conn_, "INSERT INTO users (name, email, password_hash, "
                             "default_currency, monthly_budget_cents) "
                             "VALUES (?, ?, ?, ?, ?)");
  stmt.bind_string(name);
  stmt.bind_string(email);
  stmt.bind_string(password_hash);
  stmt.bind_string(default_currency);
  if (monthly_budget_cents > 0) {
    stmt.bind_int64(monthly_budget_cents);
  } else {
    stmt.bind_null();
  }
  stmt.execute();
  return stmt.insert_id();
}

bool MySqlUserRepository::find_by_email(const std::string &email,
                                        UserRecord &out) {
  const std::string sql = "SELECT id, name, email, default_currency, "
                          "monthly_budget_cents, password_hash "
                          "FROM users WHERE email = '" +
                          escape_sql(conn_, email) + "' LIMIT 1";
  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row = res ? mysql_fetch_row(res.get()) : nullptr;
  if (!row)
    return false;

  out.user.id = parse_u64(row[0]);
  out.user.name = row[1] ? row[1] : "";
  out.user.email = row[2] ? row[2] : "";
  out.user.default_currency = row[3] ? row[3] : "USD";
  out.user.monthly_budget_cents = row[4] ? parse_i64(row[4]) : 0;
  out.password_hash = row[5] ? row[5] : "";
  return true;
}

bool MySqlUserRepository::find_by_id(UserId id, User &out) {
  const std::string sql =
      "SELECT id, name, email, default_currency, monthly_budget_cents "
      "FROM users WHERE id = " +
      std::to_string(id) + " LIMIT 1";
  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row = res ? mysql_fetch_row(res.get()) : nullptr;
  if (!row)
    return false;

  out.id = parse_u64(row[0]);
  out.name = row[1] ? row[1] : "";
  out.email = row[2] ? row[2] : "";
  out.default_currency = row[3] ? row[3] : "USD";
  out.monthly_budget_cents = row[4] ? parse_i64(row[4]) : 0;
  return true;
}

void MySqlUserRepository::update_profile(UserId id, const std::string &name,
                                         const std::string &currency,
                                         Cents monthly_budget_cents) {
  MySqlStatement stmt(conn_, "UPDATE users SET name = ?, default_currency = ?, "
                             "monthly_budget_cents = ? WHERE id = ?");
  stmt.bind_string(name);
  stmt.bind_string(currency);
  if (monthly_budget_cents > 0) {
    stmt.bind_int64(monthly_budget_cents);
  } else {
    stmt.bind_null();
  }
  stmt.bind_uint64(id);
  stmt.execute();
}

std::vector<User>
MySqlUserRepository::list_by_ids(const std::vector<UserId> &ids) {
  std::vector<User> users;
  if (ids.empty())
    return users;

  std::string in_clause;
  std::unordered_set<UserId> unique_ids;
  for (UserId id : ids) {
    if (id == 0 || !unique_ids.insert(id).second)
      continue;
    if (!in_clause.empty())
      in_clause += ',';
    in_clause += std::to_string(id);
  }
  if (in_clause.empty())
    return users;

  const std::string sql = "SELECT id, name, email, default_currency, "
                          "monthly_budget_cents FROM users WHERE id IN (" +
                          in_clause + ")";
  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    User u;
    u.id = parse_u64(row[0]);
    u.name = row[1] ? row[1] : "";
    u.email = row[2] ? row[2] : "";
    u.default_currency = row[3] ? row[3] : "USD";
    u.monthly_budget_cents = row[4] ? parse_i64(row[4]) : 0;
    users.push_back(u);
  }
  return users;
}

std::vector<User> MySqlUserRepository::search_users(const std::string &query) {
  const std::string escaped = escape_sql(conn_, escape_like(query));
  const std::string sql =
      query.empty()
          ? "SELECT id, name, email, default_currency, monthly_budget_cents "
            "FROM users ORDER BY name ASC LIMIT 25"
          : "SELECT id, name, email, default_currency, monthly_budget_cents "
            "FROM users "
            "WHERE name LIKE '%" +
                escaped + "%' ESCAPE '!' OR email LIKE '%" + escaped +
                "%' ESCAPE '!' ORDER BY name ASC LIMIT 25";
  ResultPtr res = query_result(conn_, sql);
  std::vector<User> users;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    User u;
    u.id = parse_u64(row[0]);
    u.name = row[1] ? row[1] : "";
    u.email = row[2] ? row[2] : "";
    u.default_currency = row[3] ? row[3] : "USD";
    u.monthly_budget_cents = row[4] ? parse_i64(row[4]) : 0;
    users.push_back(u);
  }
  return users;
}

void MySqlUserRepository::create_password_reset(UserId id,
                                                const std::string &token_hash) {
  MySqlStatement stmt(
      conn_, "INSERT INTO password_resets (user_id, token_hash, expires_at) "
             "VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))");
  stmt.bind_uint64(id);
  stmt.bind_string(token_hash);
  stmt.execute();
}

void MySqlUserRepository::update_password(UserId id,
                                          const std::string &password_hash) {
  MySqlStatement stmt(conn_, "UPDATE users SET password_hash = ? WHERE id = ?");
  stmt.bind_string(password_hash);
  stmt.bind_uint64(id);
  stmt.execute();
}

bool MySqlUserRepository::reset_password_with_token(
    UserId id, const std::string &token_hash,
    const std::string &password_hash) {
  TransactionGuard tx(conn_);
  MySqlStatement reset_stmt(
      conn_,
      "UPDATE password_resets SET used_at = NOW() "
      "WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND expires_at > NOW()");
  reset_stmt.bind_uint64(id);
  reset_stmt.bind_string(token_hash);
  reset_stmt.execute();
  if (mysql_stmt_affected_rows(reset_stmt.handle()) != 1) {
    tx.rollback();
    return false;
  }

  MySqlStatement user_stmt(conn_,
                           "UPDATE users SET password_hash = ? WHERE id = ?");
  user_stmt.bind_string(password_hash);
  user_stmt.bind_uint64(id);
  user_stmt.execute();
  tx.commit();
  return true;
}

// -----------------------------------------------------------------------------
// MySqlGroupRepository
// -----------------------------------------------------------------------------
GroupId
MySqlGroupRepository::create_group(const std::string &name,
                                   GroupCategory category, UserId creator_id,
                                   const std::vector<UserId> &member_ids,
                                   Cents budget_cents,
                                   SplitType default_split_type) {
  TransactionGuard tx(conn_);

  MySqlStatement group_stmt(
      conn_,
      "INSERT INTO expense_groups (name, category, created_by, budget_cents, default_split_type) "
      "VALUES (?, ?, ?, ?, ?)");
  group_stmt.bind_string(name);
  group_stmt.bind_string(category_to_string(category));
  group_stmt.bind_uint64(creator_id);
  if (budget_cents > 0) {
    group_stmt.bind_int64(budget_cents);
  } else {
    group_stmt.bind_null();
  }
  group_stmt.bind_string(split_type_to_string(default_split_type));
  group_stmt.execute();
  const GroupId group_id = group_stmt.insert_id();

  MySqlStatement member_stmt(
      conn_,
      "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)");
  member_stmt.bind_uint64(group_id);
  member_stmt.bind_uint64(creator_id);
  member_stmt.bind_string("admin");
  member_stmt.execute();

  std::unordered_set<UserId> added;
  added.insert(creator_id);
  for (UserId uid : member_ids) {
    if (uid == 0 || !added.insert(uid).second)
      continue;
    member_stmt.clear_params();
    member_stmt.bind_uint64(group_id);
    member_stmt.bind_uint64(uid);
    member_stmt.bind_string("member");
    member_stmt.execute();
  }

  tx.commit();
  return group_id;
}

std::vector<Group> MySqlGroupRepository::list_for_user(UserId user_id) {
  const std::string sql =
      "SELECT g.id, g.name, g.category, g.created_by, g.budget_cents, "
      "g.status, g.default_split_type, DATE_FORMAT(g.settled_at, '%Y-%m-%d %H:%i') "
      "FROM expense_groups g "
      "INNER JOIN group_members gm ON gm.group_id = g.id "
      "WHERE gm.user_id = " +
      std::to_string(user_id) + " ORDER BY g.updated_at DESC";

  ResultPtr res = query_result(conn_, sql);
  std::vector<Group> groups;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    Group g;
    g.id = parse_u64(row[0]);
    g.name = row[1] ? row[1] : "";
    g.category = string_to_category(row[2]);
    g.created_by = parse_u64(row[3]);
    g.budget_cents = row[4] ? parse_i64(row[4]) : 0;
    g.status = string_to_group_status(row[5]);
    g.default_split_type = string_to_split_type(row[6]);
    g.settled_at = row[7] ? row[7] : "";
    groups.push_back(g);
  }

  for (auto &g : groups) {
    g.member_ids = fetch_group_members(conn_, g.id);
  }
  return groups;
}

bool MySqlGroupRepository::find_by_id(GroupId group_id, Group &out) {
  const std::string sql =
      "SELECT id, name, category, created_by, budget_cents, status, "
      "default_split_type, DATE_FORMAT(settled_at, '%Y-%m-%d %H:%i') "
      "FROM expense_groups WHERE id = " +
      std::to_string(group_id) + " LIMIT 1";
  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row = res ? mysql_fetch_row(res.get()) : nullptr;
  if (!row)
    return false;

  out.id = parse_u64(row[0]);
  out.name = row[1] ? row[1] : "";
  out.category = string_to_category(row[2]);
  out.created_by = parse_u64(row[3]);
  out.budget_cents = row[4] ? parse_i64(row[4]) : 0;
  out.status = string_to_group_status(row[5]);
  out.default_split_type = string_to_split_type(row[6]);
  out.settled_at = row[7] ? row[7] : "";
  out.member_ids = fetch_group_members(conn_, out.id);
  return true;
}

void MySqlGroupRepository::update_budget(GroupId group_id, Cents budget_cents) {
  MySqlStatement stmt(
      conn_, "UPDATE expense_groups SET budget_cents = ? WHERE id = ?");
  if (budget_cents > 0) {
    stmt.bind_int64(budget_cents);
  } else {
    stmt.bind_null();
  }
  stmt.bind_uint64(group_id);
  stmt.execute();
}

void MySqlGroupRepository::update_status(GroupId group_id, GroupStatus status) {
  if (status == GroupStatus::Settled) {
    MySqlStatement stmt(
        conn_,
        "UPDATE expense_groups SET status = 'SETTLED', settled_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.bind_uint64(group_id);
    stmt.execute();
  } else {
    MySqlStatement stmt(
        conn_,
        "UPDATE expense_groups SET status = 'ACTIVE', settled_at = NULL WHERE id = ?");
    stmt.bind_uint64(group_id);
    stmt.execute();
  }
}

void MySqlGroupRepository::delete_group(GroupId group_id) {
  MySqlStatement stmt(conn_, "DELETE FROM expense_groups WHERE id = ?");
  stmt.bind_uint64(group_id);
  stmt.execute();
}

void MySqlGroupRepository::add_member(GroupId group_id, UserId user_id,
                                      const std::string &role) {
  MySqlStatement stmt(conn_, "INSERT IGNORE INTO group_members (group_id, "
                             "user_id, role) VALUES (?, ?, ?)");
  stmt.bind_uint64(group_id);
  stmt.bind_uint64(user_id);
  stmt.bind_string(role);
  stmt.execute();
}

void MySqlGroupRepository::remove_member(GroupId group_id, UserId user_id) {
  MySqlStatement stmt(
      conn_, "DELETE FROM group_members WHERE group_id = ? AND user_id = ?");
  stmt.bind_uint64(group_id);
  stmt.bind_uint64(user_id);
  stmt.execute();
}

// -----------------------------------------------------------------------------
// MySqlExpenseRepository
// -----------------------------------------------------------------------------
ExpenseId MySqlExpenseRepository::create_expense(const Expense &expense) {
  TransactionGuard tx(conn_);

  MySqlStatement exp_stmt(conn_,
                          "INSERT INTO expenses "
                          "(group_id, paid_by, title, description, "
                          "amount_cents, category, split_type, expense_date) "
                          "VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  exp_stmt.bind_uint64(expense.group_id);
  exp_stmt.bind_uint64(expense.paid_by);
  exp_stmt.bind_string(expense.title);
  exp_stmt.bind_string(expense.description);
  exp_stmt.bind_int64(expense.amount_cents);
  exp_stmt.bind_string(expense.category);
  exp_stmt.bind_string(split_type_to_string(expense.split_type));
  exp_stmt.bind_string(expense.expense_date);
  exp_stmt.execute();

  const ExpenseId expense_id = exp_stmt.insert_id();

  MySqlStatement split_stmt(conn_, "INSERT INTO expense_splits (expense_id, "
                                   "user_id, share_cents, percentage_bps) "
                                   "VALUES (?, ?, ?, ?)");
  for (const auto &split : expense.splits) {
    split_stmt.clear_params();
    split_stmt.bind_uint64(expense_id);
    split_stmt.bind_uint64(split.user_id);
    split_stmt.bind_int64(split.share_cents);
    if (expense.split_type == SplitType::Percent) {
      split_stmt.bind_uint32(split.percentage_bps);
    } else {
      split_stmt.bind_null();
    }
    split_stmt.execute();
  }

  tx.commit();
  return expense_id;
}

void MySqlExpenseRepository::update_expense(const Expense &expense) {
  TransactionGuard tx(conn_);

  MySqlStatement exp_stmt(
      conn_, "UPDATE expenses SET paid_by = ?, title = ?, description = ?, "
             "amount_cents = ?, "
             "category = ?, split_type = ?, expense_date = ? WHERE id = ?");
  exp_stmt.bind_uint64(expense.paid_by);
  exp_stmt.bind_string(expense.title);
  exp_stmt.bind_string(expense.description);
  exp_stmt.bind_int64(expense.amount_cents);
  exp_stmt.bind_string(expense.category);
  exp_stmt.bind_string(split_type_to_string(expense.split_type));
  exp_stmt.bind_string(expense.expense_date);
  exp_stmt.bind_uint64(expense.id);
  exp_stmt.execute();

  MySqlStatement del_stmt(conn_,
                          "DELETE FROM expense_splits WHERE expense_id = ?");
  del_stmt.bind_uint64(expense.id);
  del_stmt.execute();

  MySqlStatement split_stmt(conn_, "INSERT INTO expense_splits (expense_id, "
                                   "user_id, share_cents, percentage_bps) "
                                   "VALUES (?, ?, ?, ?)");
  for (const auto &split : expense.splits) {
    split_stmt.clear_params();
    split_stmt.bind_uint64(expense.id);
    split_stmt.bind_uint64(split.user_id);
    split_stmt.bind_int64(split.share_cents);
    if (expense.split_type == SplitType::Percent) {
      split_stmt.bind_uint32(split.percentage_bps);
    } else {
      split_stmt.bind_null();
    }
    split_stmt.execute();
  }

  tx.commit();
}

std::vector<Expense> MySqlExpenseRepository::list_by_group(GroupId group_id) {
  const std::string sql = "SELECT id, group_id, paid_by, title, description, "
                          "amount_cents, category, split_type, "
                          "DATE_FORMAT(expense_date, '%Y-%m-%d') "
                          "FROM expenses WHERE group_id = " +
                          std::to_string(group_id) +
                          " ORDER BY expense_date DESC, id DESC";

  ResultPtr res = query_result(conn_, sql);
  std::vector<Expense> expenses;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    Expense e;
    e.id = parse_u64(row[0]);
    e.group_id = parse_u64(row[1]);
    e.paid_by = parse_u64(row[2]);
    e.title = row[3] ? row[3] : "";
    e.description = row[4] ? row[4] : "";
    e.amount_cents = parse_i64(row[5]);
    e.category = row[6] ? row[6] : "General";
    e.split_type = string_to_split_type(row[7]);
    e.expense_date = row[8] ? row[8] : "";
    expenses.push_back(e);
  }

  for (auto &e : expenses) {
    e.splits = fetch_expense_splits(conn_, e.id);
  }
  return expenses;
}

bool MySqlExpenseRepository::find_by_id(ExpenseId expense_id, Expense &out) {
  const std::string sql = "SELECT id, group_id, paid_by, title, description, "
                          "amount_cents, category, split_type, "
                          "DATE_FORMAT(expense_date, '%Y-%m-%d') "
                          "FROM expenses WHERE id = " +
                          std::to_string(expense_id) + " LIMIT 1";

  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row = res ? mysql_fetch_row(res.get()) : nullptr;
  if (!row)
    return false;

  out.id = parse_u64(row[0]);
  out.group_id = parse_u64(row[1]);
  out.paid_by = parse_u64(row[2]);
  out.title = row[3] ? row[3] : "";
  out.description = row[4] ? row[4] : "";
  out.amount_cents = parse_i64(row[5]);
  out.category = row[6] ? row[6] : "General";
  out.split_type = string_to_split_type(row[7]);
  out.expense_date = row[8] ? row[8] : "";
  out.splits = fetch_expense_splits(conn_, out.id);
  return true;
}

void MySqlExpenseRepository::delete_expense(ExpenseId expense_id) {
  MySqlStatement stmt(conn_, "DELETE FROM expenses WHERE id = ?");
  stmt.bind_uint64(expense_id);
  stmt.execute();
}

// -----------------------------------------------------------------------------
// MySqlSettlementRepository
// -----------------------------------------------------------------------------
std::uint64_t
MySqlSettlementRepository::record_settlement(const Settlement &settlement) {
  const bool settled = settlement.status == SettlementStatus::Settled;
  MySqlStatement stmt(
      conn_, settled ? "INSERT INTO settlements (group_id, from_user_id, "
                       "to_user_id, amount_cents, status, note, settled_at) "
                       "VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)"
                     : "INSERT INTO settlements (group_id, from_user_id, "
                       "to_user_id, amount_cents, status, note) "
                       "VALUES (?, ?, ?, ?, ?, ?)");
  stmt.bind_uint64(settlement.group_id);
  stmt.bind_uint64(settlement.from_user_id);
  stmt.bind_uint64(settlement.to_user_id);
  stmt.bind_int64(settlement.amount_cents);
  stmt.bind_string(settlement_status_to_string(settlement.status));
  stmt.bind_string(settlement.note);
  stmt.execute();
  return stmt.insert_id();
}

bool MySqlSettlementRepository::find_by_id(std::uint64_t settlement_id,
                                           Settlement &out) {
  const std::string sql = "SELECT id, group_id, from_user_id, to_user_id, "
                          "amount_cents, status, note, "
                          "DATE_FORMAT(created_at, '%Y-%m-%d') "
                          "FROM settlements WHERE id = " +
                          std::to_string(settlement_id) + " LIMIT 1";

  ResultPtr res = query_result(conn_, sql);
  MYSQL_ROW row = res ? mysql_fetch_row(res.get()) : nullptr;
  if (!row)
    return false;

  out.id = parse_u64(row[0]);
  out.group_id = parse_u64(row[1]);
  out.from_user_id = parse_u64(row[2]);
  out.to_user_id = parse_u64(row[3]);
  out.amount_cents = parse_i64(row[4]);
  out.status = string_to_settlement_status(row[5]);
  out.note = row[6] ? row[6] : "";
  out.created_at = row[7] ? row[7] : "";
  return true;
}

std::vector<Settlement>
MySqlSettlementRepository::list_by_group(GroupId group_id) {
  const std::string sql = "SELECT id, group_id, from_user_id, to_user_id, "
                          "amount_cents, status, note, "
                          "DATE_FORMAT(created_at, '%Y-%m-%d') "
                          "FROM settlements WHERE group_id = " +
                          std::to_string(group_id) +
                          " ORDER BY created_at DESC, id DESC";

  ResultPtr res = query_result(conn_, sql);
  std::vector<Settlement> rows;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    Settlement s;
    s.id = parse_u64(row[0]);
    s.group_id = parse_u64(row[1]);
    s.from_user_id = parse_u64(row[2]);
    s.to_user_id = parse_u64(row[3]);
    s.amount_cents = parse_i64(row[4]);
    s.status = string_to_settlement_status(row[5]);
    s.note = row[6] ? row[6] : "";
    s.created_at = row[7] ? row[7] : "";
    rows.push_back(s);
  }
  return rows;
}

std::vector<Settlement>
MySqlSettlementRepository::list_for_user(UserId user_id) {
  const std::string sql =
      "SELECT s.id, s.group_id, s.from_user_id, s.to_user_id, s.amount_cents, "
      "s.status, s.note, "
      "DATE_FORMAT(s.created_at, '%Y-%m-%d') "
      "FROM settlements s "
      "INNER JOIN group_members gm ON gm.group_id = s.group_id "
      "WHERE gm.user_id = " +
      std::to_string(user_id) + " ORDER BY s.created_at DESC, s.id DESC";

  ResultPtr res = query_result(conn_, sql);
  std::vector<Settlement> rows;
  MYSQL_ROW row;
  while (res && (row = mysql_fetch_row(res.get())) != nullptr) {
    Settlement s;
    s.id = parse_u64(row[0]);
    s.group_id = parse_u64(row[1]);
    s.from_user_id = parse_u64(row[2]);
    s.to_user_id = parse_u64(row[3]);
    s.amount_cents = parse_i64(row[4]);
    s.status = string_to_settlement_status(row[5]);
    s.note = row[6] ? row[6] : "";
    s.created_at = row[7] ? row[7] : "";
    rows.push_back(s);
  }
  return rows;
}

void MySqlSettlementRepository::mark_settled(std::uint64_t settlement_id) {
  MySqlStatement stmt(conn_, "UPDATE settlements SET status = 'SETTLED', "
                             "settled_at = CURRENT_TIMESTAMP WHERE id = ?");
  stmt.bind_uint64(settlement_id);
  stmt.execute();
}

} // namespace storage
} // namespace trackbuddy
