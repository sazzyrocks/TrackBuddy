#include "trackbuddy/api/routes.hpp"

#include <nlohmann/json.hpp>

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <cstdio>
#include <ctime>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

#include "trackbuddy/analytics.hpp"
#include "trackbuddy/api/auth_service.hpp"
#include "trackbuddy/api/http_helpers.hpp"
#include "trackbuddy/balance_engine.hpp"
#include "trackbuddy/debt_simplifier.hpp"
#include "trackbuddy/splitter.hpp"
#include "trackbuddy/storage/mysql_repositories.hpp"

namespace trackbuddy {
namespace api {
namespace {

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

GroupCategory parse_category(const std::string &raw) {
  if (raw == "Trips")
    return GroupCategory::Trips;
  if (raw == "Home")
    return GroupCategory::Home;
  if (raw == "Events")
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

SplitType parse_split_type(const std::string &raw) {
  if (raw == "EXACT")
    return SplitType::Exact;
  if (raw == "PERCENT")
    return SplitType::Percent;
  return SplitType::Equal;
}

std::string compute_initials(const std::string &name) {
  std::string initials;
  if (!name.empty()) {
    initials.push_back(
        static_cast<char>(std::toupper(static_cast<unsigned char>(name[0]))));
    const auto space = name.find(' ');
    if (space != std::string::npos && space + 1 < name.size()) {
      initials.push_back(static_cast<char>(
          std::toupper(static_cast<unsigned char>(name[space + 1]))));
    }
  }
  return initials.empty() ? "TB" : initials;
}

nlohmann::json user_to_json(const User &u) {
  return nlohmann::json{
      {"id", u.id},
      {"name", u.name},
      {"email", u.email},
      {"initials", compute_initials(u.name)},
      {"defaultCurrency", u.default_currency},
      {"monthlyBudgetCents", u.monthly_budget_cents},
  };
}

std::unordered_map<UserId, User>
build_user_map(storage::MySqlUserRepository &users_repo,
               const std::vector<UserId> &ids) {
  std::unordered_map<UserId, User> map;
  for (const auto &u : users_repo.list_by_ids(ids)) {
    map[u.id] = u;
  }
  return map;
}

std::string lookup_name(const std::unordered_map<UserId, User> &map,
                        UserId id) {
  const auto it = map.find(id);
  if (it != map.end() && !it->second.name.empty())
    return it->second.name;
  return "User #" + std::to_string(id);
}

Cents compute_viewer_delta(const Expense &e, UserId viewer_id) {
  Cents your_share = 0;
  for (const auto &s : e.splits) {
    if (s.user_id == viewer_id) {
      your_share = s.share_cents;
      break;
    }
  }
  return (e.paid_by == viewer_id ? e.amount_cents : 0) - your_share;
}

nlohmann::json
expense_to_json(const Expense &e,
                const std::unordered_map<UserId, User> &users_map,
                const std::string &group_name = "", UserId viewer_id = 0) {
  nlohmann::json splits = nlohmann::json::array();
  for (const auto &s : e.splits) {
    splits.push_back({
        {"userId", s.user_id},
        {"userName", lookup_name(users_map, s.user_id)},
        {"shareCents", s.share_cents},
        {"percentageBps", s.percentage_bps},
    });
  }
  nlohmann::json obj = {
      {"id", e.id},
      {"groupId", e.group_id},
      {"paidById", e.paid_by},
      {"paidByName", lookup_name(users_map, e.paid_by)},
      {"title", e.title},
      {"description", e.description},
      {"amountCents", e.amount_cents},
      {"category", e.category},
      {"splitType", split_type_to_string(e.split_type)},
      {"date", e.expense_date},
      {"splits", splits},
  };
  if (!group_name.empty())
    obj["groupName"] = group_name;
  if (viewer_id != 0)
    obj["yourDeltaCents"] = compute_viewer_delta(e, viewer_id);
  return obj;
}

bool parse_u64_param(const std::string &raw, std::uint64_t &out) {
  try {
    std::size_t idx = 0;
    out = std::stoull(raw, &idx, 10);
    return idx == raw.size() && out > 0;
  } catch (...) {
    return false;
  }
}

bool is_member_of_group(const Group &g, UserId uid) {
  return std::find(g.member_ids.begin(), g.member_ids.end(), uid) !=
         g.member_ids.end();
}

std::string normalize_email(const std::string &raw) {
  std::size_t start = 0;
  while (start < raw.size() && std::isspace(static_cast<unsigned char>(raw[start]))) {
    ++start;
  }
  std::size_t end = raw.size();
  while (end > start && std::isspace(static_cast<unsigned char>(raw[end - 1]))) {
    --end;
  }
  std::string out = raw.substr(start, end - start);
  for (char &ch : out) {
    ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
  }
  return out;
}

bool validate_expense_members(const Group &group, UserId paid_by,
                              const std::vector<SplitShare> &splits,
                              std::string &out_error) {
  if (!is_member_of_group(group, paid_by)) {
    out_error = "Payer must be a member of this group.";
    return false;
  }
  for (const auto &s : splits) {
    if (!is_member_of_group(group, s.user_id)) {
      out_error = "All split participants must be members of this group.";
      return false;
    }
  }
  return true;
}

std::size_t count_raw_pairwise_debts(const std::vector<Expense> &expenses) {
  std::unordered_map<std::uint64_t, Cents> pair_net;
  for (const auto &e : expenses) {
    for (const auto &s : e.splits) {
      if (s.user_id == e.paid_by || s.share_cents <= 0)
        continue;
      const UserId lo = std::min(s.user_id, e.paid_by);
      const UserId hi = std::max(s.user_id, e.paid_by);
      const std::uint64_t key = (lo << 32) ^ hi;
      pair_net[key] += (s.user_id == lo ? s.share_cents : -s.share_cents);
    }
  }
  std::size_t active = 0;
  for (const auto &kv : pair_net) {
    if (kv.second != 0)
      ++active;
  }
  return active;
}

std::string group_status_to_string(GroupStatus st) {
  return st == GroupStatus::Settled ? "SETTLED" : "ACTIVE";
}

bool sync_group_settlement_status(
    storage::MySqlGroupRepository &groups_repo,
    storage::MySqlExpenseRepository &expenses_repo,
    storage::MySqlSettlementRepository &settlements_repo,
    const Group &group) {
  const auto exps = expenses_repo.list_by_group(group.id);
  if (exps.empty()) {
    if (group.status == GroupStatus::Settled) {
      groups_repo.update_status(group.id, GroupStatus::Active);
    }
    return false;
  }
  const auto sets = settlements_repo.list_by_group(group.id);
  const auto balances =
      BalanceEngine::calculate_group_balances(group.member_ids, exps, sets);
  const auto transfers = DebtSimplifier::simplify(balances);
  const bool should_archive = transfers.empty();
  if (should_archive && group.status != GroupStatus::Settled) {
    groups_repo.update_status(group.id, GroupStatus::Settled);
  } else if (!should_archive && group.status == GroupStatus::Settled) {
    groups_repo.update_status(group.id, GroupStatus::Active);
  }
  return should_archive;
}

std::string cutoff_date_for_range(const std::string &range) {
  int months_back = 0;
  if (range == "3m") months_back = 3;
  else if (range == "6m") months_back = 6;
  else if (range == "1y") months_back = 12;
  else return "";

  const std::time_t now_t = std::time(nullptr);
  std::tm tm_val{};
  if (const std::tm *local = std::localtime(&now_t)) {
    tm_val = *local;
  }
  int year = tm_val.tm_year + 1900;
  int month = tm_val.tm_mon + 1 - (months_back - 1);
  while (month <= 0) {
    month += 12;
    year -= 1;
  }
  char buf[16] = {0};
  std::snprintf(buf, sizeof(buf), "%04d-%02d-01", year, month);
  return std::string(buf);
}

std::vector<SplitParticipantInput>
parse_split_inputs(const nlohmann::json &arr) {
  std::vector<SplitParticipantInput> inputs;
  for (const auto &item : arr) {
    SplitParticipantInput p;
    p.user_id = item.at("userId").get<UserId>();
    p.exact_cents = item.value("exactCents", Cents{0});
    p.percentage_bps = item.value("percentageBps", std::uint32_t{0});
    inputs.push_back(p);
  }
  return inputs;
}

} // namespace

void register_routes(httplib::Server &server, storage::MySqlConnection &db_conn,
                     std::mutex &db_mutex, const AppConfig &config) {
  const std::string cors = config.server.cors_origin;
  const std::string secret = config.server.jwt_secret;
  const unsigned int exp_hours = config.server.jwt_expires_hours;

  server.Options(R"(/.*)",
                 [cors](const httplib::Request &, httplib::Response &res) {
                   apply_cors(res, cors);
                   res.status = 204;
                 });

  server.Get(
      "/api/health", [&db_conn, &db_mutex, cors](const httplib::Request &,
                                                 httplib::Response &res) {
        std::lock_guard<std::mutex> lock(db_mutex);
        const bool connected = db_conn.is_connected();
        send_json(res, connected ? 200 : 503,
                  {{"status", connected ? "ok" : "degraded"},
                   {"database", connected ? "connected" : "disconnected"}},
                  cors);
      });

  // ---------------------------------------------------------------------------
  // Auth & Users
  // ---------------------------------------------------------------------------
  server.Post("/api/auth/signup", [&db_conn, &db_mutex, cors, secret,
                                   exp_hours](const httplib::Request &req,
                                              httplib::Response &res) {
    try {
      const auto body = nlohmann::json::parse(req.body);
      const std::string name = body.at("name").get<std::string>();
      const std::string email = normalize_email(body.at("email").get<std::string>());
      const std::string password = body.at("password").get<std::string>();
      const std::string currency =
          body.value("defaultCurrency", std::string("USD"));
      const Cents budget_cents = body.value("monthlyBudgetCents", Cents{0});

      if (name.size() < 2 || email.find('@') == std::string::npos ||
          password.size() < 8) {
        send_error(res, 400, "Invalid signup details (password min 8 chars).",
                   cors);
        return;
      }
      if (budget_cents < 0) {
        send_error(res, 400, "Monthly budget cannot be negative.", cors);
        return;
      }

      const std::string pw_hash = AuthService::hash_password(password);

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlUserRepository users(db_conn);
      storage::UserRecord existing;
      if (users.find_by_email(email, existing)) {
        send_error(res, 409, "An account with this email already exists.",
                   cors);
        return;
      }

      const UserId uid =
          users.create_user(name, email, pw_hash, currency, budget_cents);
      const User created{uid, name, email, currency, budget_cents};
      const std::string token =
          AuthService::issue_jwt(uid, email, secret, exp_hours);
      send_json(res, 201, {{"token", token}, {"user", user_to_json(created)}},
                cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Post("/api/auth/login", [&db_conn, &db_mutex, cors, secret,
                                  exp_hours](const httplib::Request &req,
                                             httplib::Response &res) {
    try {
      const auto body = nlohmann::json::parse(req.body);
      const std::string email = normalize_email(body.at("email").get<std::string>());
      const std::string password = body.at("password").get<std::string>();

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlUserRepository users(db_conn);
      storage::UserRecord found;
      if (!users.find_by_email(email, found) ||
          !AuthService::verify_password(password, found.password_hash)) {
        send_error(res, 401, "Invalid email or password.", cors);
        return;
      }

      const std::string token = AuthService::issue_jwt(
          found.user.id, found.user.email, secret, exp_hours);
      send_json(res, 200,
                {{"token", token}, {"user", user_to_json(found.user)}}, cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Post("/api/auth/forgot-password", [&db_conn, &db_mutex,
                                            cors](const httplib::Request &req,
                                                  httplib::Response &res) {
    try {
      const auto body = nlohmann::json::parse(req.body);
      const std::string email = body.at("email").get<std::string>();
      if (email.find('@') == std::string::npos) {
        send_error(res, 400, "Enter a valid email address.", cors);
        return;
      }

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlUserRepository users(db_conn);
      storage::UserRecord found;
      if (users.find_by_email(email, found)) {
        const std::string raw_hash =
            AuthService::hash_password(email + std::to_string(found.user.id));
        users.create_password_reset(found.user.id, raw_hash.substr(0, 64));
      }
      send_json(res, 200,
                {{"message", "If an account exists for that email, reset "
                             "instructions have been queued."}},
                cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Get("/api/users/me",
             [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                 httplib::Response &res) {
               UserId uid = 0;
               if (!require_auth(req, res, secret, cors, uid))
                 return;

               std::lock_guard<std::mutex> lock(db_mutex);
               storage::MySqlUserRepository users(db_conn);
               User user;
               if (!users.find_by_id(uid, user)) {
                 send_error(res, 404, "User not found.", cors);
                 return;
               }
               send_json(res, 200, {{"user", user_to_json(user)}}, cors);
             });

  server.Patch("/api/users/me",
               [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                   httplib::Response &res) {
                 UserId uid = 0;
                 if (!require_auth(req, res, secret, cors, uid))
                   return;

                 try {
                   const auto body = nlohmann::json::parse(req.body);
                   std::lock_guard<std::mutex> lock(db_mutex);
                   storage::MySqlUserRepository users(db_conn);
                   User user;
                   if (!users.find_by_id(uid, user)) {
                     send_error(res, 404, "User not found.", cors);
                     return;
                   }
                   const std::string next_name = body.value("name", user.name);
                   const std::string next_currency =
                       body.value("defaultCurrency", user.default_currency);
                   const Cents next_budget =
                       body.value("monthlyBudgetCents", user.monthly_budget_cents);
                   if (next_budget < 0) {
                     send_error(res, 400, "Monthly budget cannot be negative.",
                                cors);
                     return;
                   }
                   users.update_profile(uid, next_name, next_currency,
                                        next_budget);
                   user.name = next_name;
                   user.default_currency = next_currency;
                   user.monthly_budget_cents = next_budget;
                   send_json(res, 200, {{"user", user_to_json(user)}}, cors);
                 } catch (const std::exception &ex) {
                   send_error(res, 400, ex.what(), cors);
                 }
               });

  server.Patch(
      "/api/users/me/password",
      [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                          httplib::Response &res) {
        UserId uid = 0;
        if (!require_auth(req, res, secret, cors, uid))
          return;

        try {
          const auto body = nlohmann::json::parse(req.body);
          const std::string current_pw =
              body.at("currentPassword").get<std::string>();
          const std::string new_pw = body.at("newPassword").get<std::string>();
          if (new_pw.size() < 8) {
            send_error(res, 400, "New password must be at least 8 characters.",
                       cors);
            return;
          }

          std::lock_guard<std::mutex> lock(db_mutex);
          storage::MySqlUserRepository users(db_conn);
          User user;
          if (!users.find_by_id(uid, user)) {
            send_error(res, 404, "User not found.", cors);
            return;
          }
          storage::UserRecord rec;
          if (!users.find_by_email(user.email, rec) ||
              !AuthService::verify_password(current_pw, rec.password_hash)) {
            send_error(res, 401, "Current password is incorrect.", cors);
            return;
          }

          users.update_password(uid, AuthService::hash_password(new_pw));
          send_json(res, 200, {{"updated", true}}, cors);
        } catch (const std::exception &ex) {
          send_error(res, 400, ex.what(), cors);
        }
      });

  server.Get("/api/users", [&db_conn, &db_mutex, cors,
                            secret](const httplib::Request &req,
                                    httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    const std::string q = req.has_param("q") ? req.get_param_value("q") : "";
    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlUserRepository users(db_conn);
    const auto matched = users.search_users(q);
    nlohmann::json arr = nlohmann::json::array();
    for (const auto &u : matched)
      arr.push_back(user_to_json(u));
    send_json(res, 200, {{"users", arr}}, cors);
  });

  // ---------------------------------------------------------------------------
  // Split Preview (stateless core engine calculation)
  // ---------------------------------------------------------------------------
  server.Post("/api/splits/preview", [cors](const httplib::Request &req,
                                            httplib::Response &res) {
    try {
      const auto body = nlohmann::json::parse(req.body);
      const Cents total_cents = body.at("amountCents").get<Cents>();
      const SplitType split_type =
          parse_split_type(body.at("splitType").get<std::string>());
      const auto participants = parse_split_inputs(body.at("participants"));

      const auto shares =
          SplitCalculator::compute(total_cents, split_type, participants);
      nlohmann::json out = nlohmann::json::array();
      for (const auto &s : shares) {
        out.push_back({
            {"userId", s.user_id},
            {"shareCents", s.share_cents},
            {"percentageBps", s.percentage_bps},
        });
      }
      send_json(res, 200, {{"splits", out}}, cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  // ---------------------------------------------------------------------------
  // Groups & Members
  // ---------------------------------------------------------------------------
  server.Get("/api/groups", [&db_conn, &db_mutex, cors,
                             secret](const httplib::Request &req,
                                     httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    std::string status_filter = "ACTIVE";
    if (req.has_param("status")) {
      const std::string raw = req.get_param_value("status");
      if (raw == "SETTLED" || raw == "ALL" || raw == "ACTIVE") {
        status_filter = raw;
      }
    }

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    auto groups = groups_repo.list_for_user(uid);
    if (status_filter == "SETTLED") {
      std::sort(groups.begin(), groups.end(), [](const Group &a, const Group &b) {
        if (a.settled_at != b.settled_at)
          return a.settled_at > b.settled_at;
        return a.id > b.id;
      });
    }

    std::vector<UserId> all_uids = {uid};
    for (const auto &g : groups) {
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    nlohmann::json list = nlohmann::json::array();

    for (const auto &g : groups) {
      const std::string st_str = group_status_to_string(g.status);
      if (status_filter != "ALL" && st_str != status_filter) {
        continue;
      }

      const auto exps = expenses_repo.list_by_group(g.id);
      const auto sets = settlements_repo.list_by_group(g.id);
      const auto balances =
          BalanceEngine::calculate_group_balances(g.member_ids, exps, sets);

      Cents total_spend = 0;
      for (const auto &e : exps)
        total_spend += e.amount_cents;

      Cents your_net = 0;
      Cents your_paid = 0;
      Cents your_share = 0;
      nlohmann::json member_summaries = nlohmann::json::array();
      for (const auto &b : balances) {
        if (b.user_id == uid) {
          your_net = b.net_cents;
          your_paid = b.total_paid_cents;
          your_share = b.total_owed_cents;
        }
        member_summaries.push_back({
            {"userId", b.user_id},
            {"userName", lookup_name(users_map, b.user_id)},
            {"totalPaidCents", b.total_paid_cents},
            {"totalOwedCents", b.total_owed_cents},
            {"netCents", b.net_cents},
        });
      }

      list.push_back({
          {"id", g.id},
          {"name", g.name},
          {"category", category_to_string(g.category)},
          {"status", st_str},
          {"defaultSplitType", split_type_to_string(g.default_split_type)},
          {"createdBy", g.created_by},
          {"settledAt", g.settled_at},
          {"budgetCents", g.budget_cents},
          {"memberIds", g.member_ids},
          {"memberSummaries", member_summaries},
          {"totalSpendCents", total_spend},
          {"yourPaidCents", your_paid},
          {"yourShareCents", your_share},
          {"yourNetCents", your_net},
          {"expenseCount", exps.size()},
          {"updatedAt",
           exps.empty() ? "No expenses yet" : exps.front().expense_date},
      });
    }

    send_json(res, 200, {{"groups", list}}, cors);
  });

  server.Post("/api/groups", [&db_conn, &db_mutex, cors,
                              secret](const httplib::Request &req,
                                      httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    try {
      const auto body = nlohmann::json::parse(req.body);
      const std::string name = body.at("name").get<std::string>();
      const GroupCategory category =
          parse_category(body.value("category", std::string("Friends")));
      std::vector<UserId> member_ids =
          body.value("memberIds", std::vector<UserId>{});
      const auto member_emails =
          body.value("memberEmails", std::vector<std::string>{});
      const Cents budget_cents = body.value("budgetCents", Cents{0});
      const SplitType default_split = parse_split_type(
          body.value("defaultSplitType", std::string("EQUAL")));

      if (name.empty()) {
        send_error(res, 400, "Group name is required.", cors);
        return;
      }
      if (budget_cents < 0) {
        send_error(res, 400, "Group budget cannot be negative.", cors);
        return;
      }

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlUserRepository users_repo(db_conn);
      for (const auto &raw_email : member_emails) {
        const std::string email = normalize_email(raw_email);
        storage::UserRecord rec;
        if (users_repo.find_by_email(email, rec)) {
          member_ids.push_back(rec.user.id);
        } else {
          send_error(res, 404, "No TrackBuddy user found with email: " + email,
                     cors);
          return;
        }
      }

      storage::MySqlGroupRepository groups_repo(db_conn);
      const GroupId gid = groups_repo.create_group(name, category, uid,
                                                   member_ids, budget_cents,
                                                   default_split);
      Group created;
      groups_repo.find_by_id(gid, created);
      send_json(res, 201,
                {{"group",
                  {{"id", created.id},
                   {"name", created.name},
                   {"category", category_to_string(created.category)},
                   {"status", group_status_to_string(created.status)},
                   {"defaultSplitType",
                    split_type_to_string(created.default_split_type)},
                   {"createdBy", created.created_by},
                   {"settledAt", created.settled_at},
                   {"budgetCents", created.budget_cents},
                   {"memberIds", created.member_ids}}}},
                cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Get(R"(/api/groups/(\d+))", [&db_conn, &db_mutex, cors,
                                      secret](const httplib::Request &req,
                                              httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId gid = 0;
    if (!parse_u64_param(req.matches[1], gid)) {
      send_error(res, 400, "Invalid group id.", cors);
      return;
    }

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);

    Group group;
    if (!groups_repo.find_by_id(gid, group)) {
      send_error(res, 404, "Group not found.", cors);
      return;
    }
    if (!is_member_of_group(group, uid)) {
      send_error(res, 403, "You are not a member of this group.", cors);
      return;
    }

    const auto exps = expenses_repo.list_by_group(gid);
    const auto sets = settlements_repo.list_by_group(gid);
    const auto balances =
        BalanceEngine::calculate_group_balances(group.member_ids, exps, sets);
    const auto transfers = DebtSimplifier::simplify(balances);

    std::vector<UserId> user_ids = group.member_ids;
    for (const auto &b : balances)
      user_ids.push_back(b.user_id);
    const auto users_map = build_user_map(users_repo, user_ids);

    nlohmann::json members_json = nlohmann::json::array();
    for (UserId mid : group.member_ids) {
      const auto it = users_map.find(mid);
      if (it != users_map.end()) {
        members_json.push_back(user_to_json(it->second));
      }
    }

    Cents total_spend = 0;
    nlohmann::json expenses_json = nlohmann::json::array();
    for (const auto &e : exps) {
      total_spend += e.amount_cents;
      expenses_json.push_back(expense_to_json(e, users_map, group.name, uid));
    }

    Cents your_net = 0;
    nlohmann::json balances_json = nlohmann::json::array();
    for (const auto &b : balances) {
      if (b.user_id == uid)
        your_net = b.net_cents;
      balances_json.push_back({
          {"userId", b.user_id},
          {"userName", lookup_name(users_map, b.user_id)},
          {"totalPaidCents", b.total_paid_cents},
          {"totalOwedCents", b.total_owed_cents},
          {"netCents", b.net_cents},
      });
    }

    nlohmann::json transfers_json = nlohmann::json::array();
    for (const auto &t : transfers) {
      transfers_json.push_back({
          {"fromUserId", t.from_user_id},
          {"fromName", lookup_name(users_map, t.from_user_id)},
          {"toUserId", t.to_user_id},
          {"toName", lookup_name(users_map, t.to_user_id)},
          {"amountCents", t.amount_cents},
      });
    }

    nlohmann::json settlements_json = nlohmann::json::array();
    for (const auto &s : sets) {
      settlements_json.push_back({
          {"id", s.id},
          {"groupId", s.group_id},
          {"fromUserId", s.from_user_id},
          {"fromName", lookup_name(users_map, s.from_user_id)},
          {"toUserId", s.to_user_id},
          {"toName", lookup_name(users_map, s.to_user_id)},
          {"amountCents", s.amount_cents},
          {"status",
           s.status == SettlementStatus::Pending ? "PENDING" : "SETTLED"},
          {"note", s.note},
          {"date", s.created_at},
      });
    }

    send_json(res, 200,
              {{"group",
                {{"id", group.id},
                 {"name", group.name},
                 {"category", category_to_string(group.category)},
                 {"status", group_status_to_string(group.status)},
                 {"defaultSplitType",
                  split_type_to_string(group.default_split_type)},
                 {"settledAt", group.settled_at},
                 {"budgetCents", group.budget_cents},
                 {"createdBy", group.created_by},
                 {"totalSpendCents", total_spend},
                 {"yourNetCents", your_net},
                 {"expenseCount", exps.size()}}},
               {"members", members_json},
               {"memberBalances", balances_json},
               {"simplifiedTransfers", transfers_json},
               {"settlements", settlements_json},
               {"expenses", expenses_json}},
              cors);
  });

  server.Post(R"(/api/groups/(\d+)/reopen)", [&db_conn, &db_mutex, cors,
                                             secret](const httplib::Request &req,
                                                     httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId gid = 0;
    if (!parse_u64_param(req.matches[1], gid)) {
      send_error(res, 400, "Invalid group id.", cors);
      return;
    }

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    Group group;
    if (!groups_repo.find_by_id(gid, group) || !is_member_of_group(group, uid)) {
      send_error(res, 403, "Group access denied.", cors);
      return;
    }
    groups_repo.update_status(gid, GroupStatus::Active);
    send_json(res, 200, {{"status", "ACTIVE"}}, cors);
  });

  server.Patch(R"(/api/groups/(\d+))", [&db_conn, &db_mutex, cors,
                                        secret](const httplib::Request &req,
                                                httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId gid = 0;
    if (!parse_u64_param(req.matches[1], gid)) {
      send_error(res, 400, "Invalid group id.", cors);
      return;
    }

    try {
      const auto body = nlohmann::json::parse(req.body);
      const Cents budget_cents = body.value("budgetCents", Cents{0});
      if (budget_cents < 0) {
        send_error(res, 400, "Group budget cannot be negative.", cors);
        return;
      }

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlGroupRepository groups_repo(db_conn);
      Group group;
      if (!groups_repo.find_by_id(gid, group) ||
          !is_member_of_group(group, uid)) {
        send_error(res, 403, "Group access denied.", cors);
        return;
      }

      groups_repo.update_budget(gid, budget_cents);
      send_json(res, 200, {{"budgetCents", budget_cents}}, cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Delete(R"(/api/groups/(\d+))", [&db_conn, &db_mutex, cors,
                                         secret](const httplib::Request &req,
                                                 httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId gid = 0;
    if (!parse_u64_param(req.matches[1], gid)) {
      send_error(res, 400, "Invalid group id.", cors);
      return;
    }

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    Group group;
    if (!groups_repo.find_by_id(gid, group)) {
      send_error(res, 404, "Group not found.", cors);
      return;
    }
    if (!is_member_of_group(group, uid)) {
      send_error(res, 403, "Not authorized to delete this group.", cors);
      return;
    }
    groups_repo.delete_group(gid);
    send_json(res, 200, {{"deleted", true}}, cors);
  });

  server.Post(
      R"(/api/groups/(\d+)/members)",
      [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                          httplib::Response &res) {
        UserId uid = 0;
        if (!require_auth(req, res, secret, cors, uid))
          return;

        GroupId gid = 0;
        if (!parse_u64_param(req.matches[1], gid)) {
          send_error(res, 400, "Invalid group id.", cors);
          return;
        }

        try {
          const auto body = nlohmann::json::parse(req.body);
          std::lock_guard<std::mutex> lock(db_mutex);
          storage::MySqlGroupRepository groups_repo(db_conn);
          storage::MySqlUserRepository users_repo(db_conn);

          Group group;
          if (!groups_repo.find_by_id(gid, group) ||
              !is_member_of_group(group, uid)) {
            send_error(res, 403, "Group access denied.", cors);
            return;
          }

          User target;
          if (body.contains("email")) {
            storage::UserRecord rec;
            const std::string email = body.at("email").get<std::string>();
            if (!users_repo.find_by_email(email, rec)) {
              send_error(res, 404, "No TrackBuddy account found for " + email,
                         cors);
              return;
            }
            target = rec.user;
          } else {
            const UserId target_id = body.at("userId").get<UserId>();
            if (!users_repo.find_by_id(target_id, target)) {
              send_error(res, 404, "User not found.", cors);
              return;
            }
          }

          groups_repo.add_member(gid, target.id, "member");
          send_json(res, 201, {{"member", user_to_json(target)}}, cors);
        } catch (const std::exception &ex) {
          send_error(res, 400, ex.what(), cors);
        }
      });

  server.Delete(R"(/api/groups/(\d+)/members/(\d+))",
                [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                    httplib::Response &res) {
                  UserId uid = 0;
                  if (!require_auth(req, res, secret, cors, uid))
                    return;

                  GroupId gid = 0;
                  UserId target_uid = 0;
                  if (!parse_u64_param(req.matches[1], gid) ||
                      !parse_u64_param(req.matches[2], target_uid)) {
                    send_error(res, 400, "Invalid group or user id.", cors);
                    return;
                  }

                  std::lock_guard<std::mutex> lock(db_mutex);
                  storage::MySqlGroupRepository groups_repo(db_conn);
                  Group group;
                  if (!groups_repo.find_by_id(gid, group) ||
                      !is_member_of_group(group, uid)) {
                    send_error(res, 403, "Group access denied.", cors);
                    return;
                  }
                  if (group.member_ids.size() <= 1) {
                    send_error(res, 400,
                               "Cannot remove the last member of a group.",
                               cors);
                    return;
                  }

                  groups_repo.remove_member(gid, target_uid);
                  send_json(res, 200, {{"removed", true}}, cors);
                });

  // ---------------------------------------------------------------------------
  // Expenses (List, Create, Get, Update, Delete)
  // ---------------------------------------------------------------------------
  server.Post(R"(/api/groups/(\d+)/expenses)", [&db_conn, &db_mutex, cors,
                                                secret](
                                                   const httplib::Request &req,
                                                   httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId gid = 0;
    if (!parse_u64_param(req.matches[1], gid)) {
      send_error(res, 400, "Invalid group id.", cors);
      return;
    }

    try {
      const auto body = nlohmann::json::parse(req.body);
      Expense exp;
      exp.group_id = gid;
      exp.paid_by = body.value("paidById", uid);
      exp.title = body.at("title").get<std::string>();
      exp.description = body.value("description", std::string(""));
      exp.amount_cents = body.at("amountCents").get<Cents>();
      exp.category = body.value("category", std::string("General"));
      exp.split_type =
          parse_split_type(body.value("splitType", std::string("EQUAL")));
      exp.expense_date = body.at("date").get<std::string>();

      const auto inputs = parse_split_inputs(body.at("participants"));
      exp.splits =
          SplitCalculator::compute(exp.amount_cents, exp.split_type, inputs);

      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlGroupRepository groups_repo(db_conn);
      Group group;
      if (!groups_repo.find_by_id(gid, group) ||
          !is_member_of_group(group, uid)) {
        send_error(res, 403, "Group access denied.", cors);
        return;
      }

      std::string member_err;
      if (!validate_expense_members(group, exp.paid_by, exp.splits, member_err)) {
        send_error(res, 400, member_err, cors);
        return;
      }

      storage::MySqlExpenseRepository expenses_repo(db_conn);
      storage::MySqlSettlementRepository settlements_repo(db_conn);
      storage::MySqlUserRepository users_repo(db_conn);
      exp.id = expenses_repo.create_expense(exp);
      sync_group_settlement_status(groups_repo, expenses_repo, settlements_repo,
                                   group);
      const auto users_map = build_user_map(users_repo, group.member_ids);
      send_json(res, 201,
                {{"expense", expense_to_json(exp, users_map, group.name, uid)}},
                cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Get(R"(/api/groups/(\d+)/expenses)",
             [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                 httplib::Response &res) {
               UserId uid = 0;
               if (!require_auth(req, res, secret, cors, uid))
                 return;

               GroupId gid = 0;
               if (!parse_u64_param(req.matches[1], gid)) {
                 send_error(res, 400, "Invalid group id.", cors);
                 return;
               }

               std::lock_guard<std::mutex> lock(db_mutex);
               storage::MySqlGroupRepository groups_repo(db_conn);
               Group group;
               if (!groups_repo.find_by_id(gid, group) ||
                   !is_member_of_group(group, uid)) {
                 send_error(res, 403, "Group access denied.", cors);
                 return;
               }

               storage::MySqlExpenseRepository expenses_repo(db_conn);
               storage::MySqlUserRepository users_repo(db_conn);
               const auto expenses = expenses_repo.list_by_group(gid);
               const auto users_map =
                   build_user_map(users_repo, group.member_ids);
               nlohmann::json arr = nlohmann::json::array();
               for (const auto &e : expenses) {
                 arr.push_back(expense_to_json(e, users_map, group.name, uid));
               }
               send_json(res, 200,
                         {{"expenses", arr}, {"groupName", group.name}}, cors);
             });

  server.Get(R"(/api/expenses/(\d+))", [&db_conn, &db_mutex, cors,
                                        secret](const httplib::Request &req,
                                                httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    ExpenseId eid = 0;
    if (!parse_u64_param(req.matches[1], eid)) {
      send_error(res, 400, "Invalid expense id.", cors);
      return;
    }

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    Expense exp;
    if (!expenses_repo.find_by_id(eid, exp)) {
      send_error(res, 404, "Expense not found.", cors);
      return;
    }
    Group group;
    if (!groups_repo.find_by_id(exp.group_id, group) ||
        !is_member_of_group(group, uid)) {
      send_error(res, 403, "Expense access denied.", cors);
      return;
    }

    const auto users_map = build_user_map(users_repo, group.member_ids);
    nlohmann::json members_json = nlohmann::json::array();
    for (UserId mid : group.member_ids) {
      const auto it = users_map.find(mid);
      if (it != users_map.end())
        members_json.push_back(user_to_json(it->second));
    }

    send_json(res, 200,
              {{"expense", expense_to_json(exp, users_map, group.name, uid)},
               {"groupMembers", members_json}},
              cors);
  });

  server.Patch(R"(/api/expenses/(\d+))", [&db_conn, &db_mutex, cors,
                                          secret](const httplib::Request &req,
                                                  httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    ExpenseId eid = 0;
    if (!parse_u64_param(req.matches[1], eid)) {
      send_error(res, 400, "Invalid expense id.", cors);
      return;
    }

    try {
      const auto body = nlohmann::json::parse(req.body);
      std::lock_guard<std::mutex> lock(db_mutex);
      storage::MySqlExpenseRepository expenses_repo(db_conn);
      storage::MySqlGroupRepository groups_repo(db_conn);
      storage::MySqlUserRepository users_repo(db_conn);

      Expense exp;
      if (!expenses_repo.find_by_id(eid, exp)) {
        send_error(res, 404, "Expense not found.", cors);
        return;
      }
      Group group;
      if (!groups_repo.find_by_id(exp.group_id, group) ||
          !is_member_of_group(group, uid)) {
        send_error(res, 403, "Expense access denied.", cors);
        return;
      }

      exp.paid_by = body.value("paidById", exp.paid_by);
      exp.title = body.value("title", exp.title);
      exp.description = body.value("description", exp.description);
      exp.amount_cents = body.value("amountCents", exp.amount_cents);
      exp.category = body.value("category", exp.category);
      if (body.contains("splitType")) {
        exp.split_type =
            parse_split_type(body.at("splitType").get<std::string>());
      }
      exp.expense_date = body.value("date", exp.expense_date);
      if (body.contains("participants")) {
        const auto inputs = parse_split_inputs(body.at("participants"));
        exp.splits =
            SplitCalculator::compute(exp.amount_cents, exp.split_type, inputs);
      }

      std::string member_err;
      if (!validate_expense_members(group, exp.paid_by, exp.splits, member_err)) {
        send_error(res, 400, member_err, cors);
        return;
      }

      storage::MySqlSettlementRepository settlements_repo(db_conn);
      expenses_repo.update_expense(exp);
      sync_group_settlement_status(groups_repo, expenses_repo, settlements_repo,
                                   group);
      const auto users_map = build_user_map(users_repo, group.member_ids);
      send_json(res, 200,
                {{"expense", expense_to_json(exp, users_map, group.name, uid)}},
                cors);
    } catch (const std::exception &ex) {
      send_error(res, 400, ex.what(), cors);
    }
  });

  server.Delete(R"(/api/expenses/(\d+))",
                [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                    httplib::Response &res) {
                  UserId uid = 0;
                  if (!require_auth(req, res, secret, cors, uid))
                    return;

                  ExpenseId eid = 0;
                  if (!parse_u64_param(req.matches[1], eid)) {
                    send_error(res, 400, "Invalid expense id.", cors);
                    return;
                  }

                  std::lock_guard<std::mutex> lock(db_mutex);
                  storage::MySqlExpenseRepository expenses_repo(db_conn);
                  storage::MySqlGroupRepository groups_repo(db_conn);
                  Expense exp;
                  if (!expenses_repo.find_by_id(eid, exp)) {
                    send_error(res, 404, "Expense not found.", cors);
                    return;
                  }
                  Group group;
                  if (!groups_repo.find_by_id(exp.group_id, group) ||
                      !is_member_of_group(group, uid)) {
                    send_error(res, 403, "Expense access denied.", cors);
                    return;
                  }

                  storage::MySqlSettlementRepository settlements_repo(db_conn);
                  expenses_repo.delete_expense(eid);
                  sync_group_settlement_status(groups_repo, expenses_repo,
                                               settlements_repo, group);
                  send_json(res, 200, {{"deleted", true}}, cors);
                });

  // ---------------------------------------------------------------------------
  // Balances & Settlements
  // ---------------------------------------------------------------------------
  server.Get("/api/balances", [&db_conn, &db_mutex, cors,
                               secret](const httplib::Request &req,
                                       httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    const auto groups = groups_repo.list_for_user(uid);
    std::vector<UserId> all_uids = {uid};
    for (const auto &g : groups) {
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    Cents total_receivable = 0;
    Cents total_payable = 0;
    std::size_t raw_pairwise_count = 0;
    nlohmann::json simplified_all = nlohmann::json::array();
    nlohmann::json groups_balances = nlohmann::json::array();

    for (const auto &g : groups) {
      if (g.status == GroupStatus::Settled) {
        continue;
      }
      const auto exps = expenses_repo.list_by_group(g.id);
      const auto sets = settlements_repo.list_by_group(g.id);
      const auto balances =
          BalanceEngine::calculate_group_balances(g.member_ids, exps, sets);
      const auto transfers = DebtSimplifier::simplify(balances);
      if (!transfers.empty()) {
        raw_pairwise_count += count_raw_pairwise_debts(exps);
      }

      nlohmann::json member_json = nlohmann::json::array();
      for (const auto &b : balances) {
        if (b.user_id == uid) {
          if (b.net_cents > 0)
            total_receivable += b.net_cents;
          else if (b.net_cents < 0)
            total_payable += -b.net_cents;
        }
        member_json.push_back({
            {"userId", b.user_id},
            {"userName", lookup_name(users_map, b.user_id)},
            {"totalPaidCents", b.total_paid_cents},
            {"totalOwedCents", b.total_owed_cents},
            {"netCents", b.net_cents},
        });
      }

      for (const auto &t : transfers) {
        simplified_all.push_back({
            {"groupId", g.id},
            {"groupName", g.name},
            {"fromUserId", t.from_user_id},
            {"fromName", lookup_name(users_map, t.from_user_id)},
            {"toUserId", t.to_user_id},
            {"toName", lookup_name(users_map, t.to_user_id)},
            {"amountCents", t.amount_cents},
        });
      }

      groups_balances.push_back({
          {"groupId", g.id},
          {"groupName", g.name},
          {"category", category_to_string(g.category)},
          {"memberBalances", member_json},
      });
    }

    send_json(res, 200,
              {{"summary",
                {{"owedToYouCents", total_receivable},
                 {"youOweCents", total_payable},
                 {"netBalanceCents", total_receivable - total_payable},
                 {"rawPairwiseCount", raw_pairwise_count},
                 {"simplifiedCount", simplified_all.size()}}},
               {"simplifiedTransfers", simplified_all},
               {"groupBalances", groups_balances}},
              cors);
  });

  server.Get(R"(/api/groups/(\d+)/balances)",
             [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                 httplib::Response &res) {
               UserId uid = 0;
               if (!require_auth(req, res, secret, cors, uid))
                 return;

               GroupId gid = 0;
               if (!parse_u64_param(req.matches[1], gid)) {
                 send_error(res, 400, "Invalid group id.", cors);
                 return;
               }

               std::lock_guard<std::mutex> lock(db_mutex);
               storage::MySqlGroupRepository groups_repo(db_conn);
               storage::MySqlExpenseRepository expenses_repo(db_conn);
               storage::MySqlSettlementRepository settlements_repo(db_conn);
               storage::MySqlUserRepository users_repo(db_conn);

               Group group;
               if (!groups_repo.find_by_id(gid, group) ||
                   !is_member_of_group(group, uid)) {
                 send_error(res, 403, "Group access denied.", cors);
                 return;
               }

               const auto exps = expenses_repo.list_by_group(gid);
               const auto sets = settlements_repo.list_by_group(gid);
               const auto balances = BalanceEngine::calculate_group_balances(
                   group.member_ids, exps, sets);
               const auto simplified = DebtSimplifier::simplify(balances);
               const auto users_map =
                   build_user_map(users_repo, group.member_ids);

               nlohmann::json member_json = nlohmann::json::array();
               for (const auto &b : balances) {
                 member_json.push_back({
                     {"userId", b.user_id},
                     {"userName", lookup_name(users_map, b.user_id)},
                     {"totalPaidCents", b.total_paid_cents},
                     {"totalOwedCents", b.total_owed_cents},
                     {"netCents", b.net_cents},
                 });
               }

               nlohmann::json transfers_json = nlohmann::json::array();
               for (const auto &t : simplified) {
                 transfers_json.push_back({
                     {"fromUserId", t.from_user_id},
                     {"fromName", lookup_name(users_map, t.from_user_id)},
                     {"toUserId", t.to_user_id},
                     {"toName", lookup_name(users_map, t.to_user_id)},
                     {"amountCents", t.amount_cents},
                 });
               }

               send_json(res, 200,
                         {{"memberBalances", member_json},
                          {"simplifiedTransfers", transfers_json}},
                         cors);
             });

  server.Get("/api/settlements", [&db_conn, &db_mutex, cors,
                                  secret](const httplib::Request &req,
                                          httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    const auto groups = groups_repo.list_for_user(uid);
    const auto history = settlements_repo.list_for_user(uid);

    std::unordered_map<GroupId, std::string> group_names;
    std::vector<UserId> all_uids = {uid};
    for (const auto &g : groups) {
      group_names[g.id] = g.name;
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
    }
    for (const auto &s : history) {
      all_uids.push_back(s.from_user_id);
      all_uids.push_back(s.to_user_id);
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    nlohmann::json recommended = nlohmann::json::array();
    for (const auto &g : groups) {
      if (g.status == GroupStatus::Settled) {
        continue;
      }
      const auto exps = expenses_repo.list_by_group(g.id);
      const auto sets = settlements_repo.list_by_group(g.id);
      const auto balances =
          BalanceEngine::calculate_group_balances(g.member_ids, exps, sets);
      for (const auto &t : DebtSimplifier::simplify(balances)) {
        recommended.push_back({
            {"groupId", g.id},
            {"groupName", g.name},
            {"fromUserId", t.from_user_id},
            {"fromName", lookup_name(users_map, t.from_user_id)},
            {"toUserId", t.to_user_id},
            {"toName", lookup_name(users_map, t.to_user_id)},
            {"amountCents", t.amount_cents},
        });
      }
    }

    nlohmann::json history_json = nlohmann::json::array();
    for (const auto &s : history) {
      history_json.push_back({
          {"id", s.id},
          {"groupId", s.group_id},
          {"groupName",
           group_names.count(s.group_id) ? group_names[s.group_id] : "Group"},
          {"fromUserId", s.from_user_id},
          {"fromName", lookup_name(users_map, s.from_user_id)},
          {"toUserId", s.to_user_id},
          {"toName", lookup_name(users_map, s.to_user_id)},
          {"amountCents", s.amount_cents},
          {"status",
           s.status == SettlementStatus::Pending ? "PENDING" : "SETTLED"},
          {"note", s.note},
          {"date", s.created_at},
      });
    }

    send_json(res, 200,
              {{"recommended", recommended}, {"history", history_json}}, cors);
  });

  server.Get(
      R"(/api/groups/(\d+)/settlements)",
      [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                          httplib::Response &res) {
        UserId uid = 0;
        if (!require_auth(req, res, secret, cors, uid))
          return;

        GroupId gid = 0;
        if (!parse_u64_param(req.matches[1], gid)) {
          send_error(res, 400, "Invalid group id.", cors);
          return;
        }

        std::lock_guard<std::mutex> lock(db_mutex);
        storage::MySqlGroupRepository groups_repo(db_conn);
        Group group;
        if (!groups_repo.find_by_id(gid, group) ||
            !is_member_of_group(group, uid)) {
          send_error(res, 403, "Group access denied.", cors);
          return;
        }

        storage::MySqlSettlementRepository settlements_repo(db_conn);
        storage::MySqlUserRepository users_repo(db_conn);
        const auto list = settlements_repo.list_by_group(gid);
        const auto users_map = build_user_map(users_repo, group.member_ids);
        nlohmann::json arr = nlohmann::json::array();
        for (const auto &s : list) {
          arr.push_back({
              {"id", s.id},
              {"groupId", s.group_id},
              {"fromUserId", s.from_user_id},
              {"fromName", lookup_name(users_map, s.from_user_id)},
              {"toUserId", s.to_user_id},
              {"toName", lookup_name(users_map, s.to_user_id)},
              {"amountCents", s.amount_cents},
              {"status",
               s.status == SettlementStatus::Pending ? "PENDING" : "SETTLED"},
              {"note", s.note},
              {"date", s.created_at},
          });
        }
        send_json(res, 200, {{"settlements", arr}}, cors);
      });

  server.Post(R"(/api/groups/(\d+)/settlements)",
              [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                  httplib::Response &res) {
                UserId uid = 0;
                if (!require_auth(req, res, secret, cors, uid))
                  return;

                GroupId gid = 0;
                if (!parse_u64_param(req.matches[1], gid)) {
                  send_error(res, 400, "Invalid group id.", cors);
                  return;
                }

                try {
                  const auto body = nlohmann::json::parse(req.body);
                  Settlement st;
                  st.group_id = gid;
                  st.from_user_id = body.value("fromUserId", uid);
                  st.to_user_id = body.at("toUserId").get<UserId>();
                  st.amount_cents = body.at("amountCents").get<Cents>();
                  st.status =
                      body.value("status", std::string("SETTLED")) == "PENDING"
                          ? SettlementStatus::Pending
                          : SettlementStatus::Settled;
                  st.note = body.value("note", std::string(""));

                  if (st.amount_cents <= 0) {
                    send_error(res, 400,
                               "Settlement amount must be positive.", cors);
                    return;
                  }
                  if (st.from_user_id == st.to_user_id) {
                    send_error(res, 400,
                               "Payer and recipient must be different users.",
                               cors);
                    return;
                  }

                  std::lock_guard<std::mutex> lock(db_mutex);
                  storage::MySqlGroupRepository groups_repo(db_conn);
                  Group group;
                  if (!groups_repo.find_by_id(gid, group) ||
                      !is_member_of_group(group, uid)) {
                    send_error(res, 403, "Group access denied.", cors);
                    return;
                  }
                  if (!is_member_of_group(group, st.from_user_id) ||
                      !is_member_of_group(group, st.to_user_id)) {
                    send_error(res, 400,
                               "Both settlement users must belong to this group.",
                               cors);
                    return;
                  }
                  if (uid != st.from_user_id && uid != st.to_user_id &&
                      uid != group.created_by) {
                    send_error(res, 403,
                               "Only the payer, recipient, or group creator can record this payment.",
                               cors);
                    return;
                  }

                  storage::MySqlExpenseRepository expenses_repo(db_conn);
                  storage::MySqlSettlementRepository settlements_repo(db_conn);
                  st.id = settlements_repo.record_settlement(st);
                  const bool archived = sync_group_settlement_status(
                      groups_repo, expenses_repo, settlements_repo, group);
                  send_json(res, 201,
                            {{"settlementId", st.id},
                             {"groupArchived", archived},
                             {"groupStatus",
                              archived ? "SETTLED" : "ACTIVE"}},
                            cors);
                } catch (const std::exception &ex) {
                  send_error(res, 400, ex.what(), cors);
                }
              });

  server.Patch(R"(/api/settlements/(\d+)/settle)",
               [&db_conn, &db_mutex, cors, secret](const httplib::Request &req,
                                                   httplib::Response &res) {
                 UserId uid = 0;
                 if (!require_auth(req, res, secret, cors, uid))
                   return;

                 std::uint64_t sid = 0;
                 if (!parse_u64_param(req.matches[1], sid)) {
                   send_error(res, 400, "Invalid settlement id.", cors);
                   return;
                 }

                 std::lock_guard<std::mutex> lock(db_mutex);
                 storage::MySqlSettlementRepository settlements_repo(db_conn);
                 storage::MySqlExpenseRepository expenses_repo(db_conn);
                 storage::MySqlGroupRepository groups_repo(db_conn);

                 Settlement st;
                 if (!settlements_repo.find_by_id(sid, st)) {
                   send_error(res, 404, "Settlement not found.", cors);
                   return;
                 }
                 Group group;
                 if (!groups_repo.find_by_id(st.group_id, group) ||
                     !is_member_of_group(group, uid)) {
                   send_error(res, 403, "Settlement access denied.", cors);
                   return;
                 }
                 if (uid != st.from_user_id && uid != st.to_user_id &&
                     uid != group.created_by) {
                   send_error(res, 403,
                              "Only the payer, recipient, or group creator can settle this payment.",
                              cors);
                   return;
                 }

                 settlements_repo.mark_settled(sid);
                 const bool archived = sync_group_settlement_status(
                     groups_repo, expenses_repo, settlements_repo, group);
                 send_json(res, 200,
                           {{"settled", true},
                            {"groupArchived", archived},
                            {"groupStatus",
                             archived ? "SETTLED" : "ACTIVE"}},
                           cors);
               });

  // ---------------------------------------------------------------------------
  // Dashboard & Analytics
  // ---------------------------------------------------------------------------
  server.Get("/api/dashboard", [&db_conn, &db_mutex, cors,
                                secret](const httplib::Request &req,
                                        httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    const auto groups = groups_repo.list_for_user(uid);
    std::vector<UserId> all_uids = {uid};
    std::unordered_map<GroupId, std::string> group_names;
    for (const auto &g : groups) {
      group_names[g.id] = g.name;
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    std::vector<Expense> all_expenses;
    nlohmann::json groups_json = nlohmann::json::array();
    nlohmann::json simplified_json = nlohmann::json::array();

    Cents total_expenses = 0;
    Cents you_owe = 0;
    Cents owed_to_you = 0;

    for (const auto &g : groups) {
      if (g.status == GroupStatus::Settled) {
        continue;
      }
      const auto exps = expenses_repo.list_by_group(g.id);
      const auto sets = settlements_repo.list_by_group(g.id);
      const auto balances =
          BalanceEngine::calculate_group_balances(g.member_ids, exps, sets);
      const auto transfers = DebtSimplifier::simplify(balances);

      Cents group_total = 0;
      for (const auto &e : exps) {
        group_total += e.amount_cents;
        all_expenses.push_back(e);
      }
      total_expenses += group_total;

      Cents your_net = 0;
      for (const auto &b : balances) {
        if (b.user_id == uid) {
          your_net = b.net_cents;
          break;
        }
      }
      if (your_net > 0)
        owed_to_you += your_net;
      else if (your_net < 0)
        you_owe += -your_net;

      if (g.status == GroupStatus::Active) {
        groups_json.push_back({
            {"id", g.id},
            {"name", g.name},
            {"category", category_to_string(g.category)},
            {"budgetCents", g.budget_cents},
            {"memberIds", g.member_ids},
            {"totalSpendCents", group_total},
            {"yourNetCents", your_net},
            {"expenseCount", exps.size()},
            {"updatedAt",
             exps.empty() ? "No expenses yet" : exps.front().expense_date},
        });
      }

      for (std::size_t idx = 0; idx < transfers.size(); ++idx) {
        const auto &t = transfers[idx];
        simplified_json.push_back({
            {"id", std::to_string(g.id) + "-" + std::to_string(idx)},
            {"groupId", g.id},
            {"groupName", g.name},
            {"fromId", t.from_user_id},
            {"fromName", lookup_name(users_map, t.from_user_id)},
            {"toId", t.to_user_id},
            {"toName", lookup_name(users_map, t.to_user_id)},
            {"amountCents", t.amount_cents},
            {"reason", "Min-transaction settlement across " +
                           std::to_string(exps.size()) + " expenses"},
        });
      }
    }

    const auto report = AnalyticsEngine::build_report(all_expenses, uid);
    nlohmann::json monthly_json = nlohmann::json::array();
    for (const auto &m : report.monthly) {
      monthly_json.push_back({
          {"month", m.month},
          {"total", static_cast<double>(m.total_cents) / 100.0},
          {"yourShare", static_cast<double>(m.user_share_cents) / 100.0},
      });
    }

    const std::time_t now_t = std::time(nullptr);
    const std::tm *now_tm = std::localtime(&now_t);
    char ym_buf[8] = {0};
    if (now_tm)
      std::strftime(ym_buf, sizeof(ym_buf), "%Y-%m", now_tm);
    const std::string current_ym(ym_buf);

    Cents current_month_share = 0;
    for (const auto &m : report.monthly) {
      if (m.month == current_ym) {
        current_month_share = m.user_share_cents;
        break;
      }
    }
    const Cents viewer_budget =
        users_map.count(uid) ? users_map.at(uid).monthly_budget_cents : 0;

    std::sort(all_expenses.begin(), all_expenses.end(),
              [](const Expense &a, const Expense &b) {
                if (a.expense_date != b.expense_date)
                  return a.expense_date > b.expense_date;
                return a.id > b.id;
              });

    nlohmann::json recent_json = nlohmann::json::array();
    const std::size_t limit = std::min<std::size_t>(all_expenses.size(), 8);
    for (std::size_t i = 0; i < limit; ++i) {
      const auto &e = all_expenses[i];
      const std::string gname =
          group_names.count(e.group_id) ? group_names[e.group_id] : "Group";
      recent_json.push_back(expense_to_json(e, users_map, gname, uid));
    }

    send_json(res, 200,
              {{"summary",
                {{"totalExpensesCents", total_expenses},
                 {"youOweCents", you_owe},
                 {"owedToYouCents", owed_to_you},
                 {"netBalanceCents", owed_to_you - you_owe},
                 {"monthlyBudgetCents", viewer_budget},
                 {"currentMonthShareCents", current_month_share}}},
               {"groups", groups_json},
               {"recentExpenses", recent_json},
               {"monthlySpending", monthly_json},
               {"simplifiedBalances", simplified_json}},
              cors);
  });

  server.Get("/api/notifications", [&db_conn, &db_mutex, cors,
                                    secret](const httplib::Request &req,
                                            httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlSettlementRepository settlements_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    const auto groups = groups_repo.list_for_user(uid);
    const auto settlements = settlements_repo.list_for_user(uid);

    std::unordered_map<GroupId, std::string> group_names;
    std::vector<UserId> all_uids = {uid};
    for (const auto &g : groups) {
      group_names[g.id] = g.name;
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
    }
    for (const auto &s : settlements) {
      all_uids.push_back(s.from_user_id);
      all_uids.push_back(s.to_user_id);
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    struct NotifItem {
      std::string id;
      std::string type;
      std::string text;
      std::string date;
      std::string link;
      std::uint64_t sort_id;
    };
    std::vector<NotifItem> items;

    for (const auto &g : groups) {
      for (const auto &e : expenses_repo.list_by_group(g.id)) {
        const std::string actor = lookup_name(users_map, e.paid_by);
        items.push_back({
            "exp-" + std::to_string(e.id),
            "expense",
            actor + " recorded \"" + e.title + "\" in " + g.name,
            e.expense_date,
            "/expenses/" + std::to_string(e.id),
            e.id,
        });
      }
    }

    for (const auto &s : settlements) {
      const std::string from_name = lookup_name(users_map, s.from_user_id);
      const std::string to_name = lookup_name(users_map, s.to_user_id);
      const std::string gname =
          group_names.count(s.group_id) ? group_names[s.group_id] : "group";
      items.push_back({
          "stl-" + std::to_string(s.id),
          "settlement",
          from_name + " settled with " + to_name + " in " + gname,
          s.created_at,
          "/settlements",
          s.id,
      });
    }

    std::sort(items.begin(), items.end(),
              [](const NotifItem &a, const NotifItem &b) {
                if (a.date != b.date)
                  return a.date > b.date;
                return a.sort_id > b.sort_id;
              });

    nlohmann::json arr = nlohmann::json::array();
    const std::size_t limit = std::min<std::size_t>(items.size(), 12);
    for (std::size_t i = 0; i < limit; ++i) {
      arr.push_back({
          {"id", items[i].id},
          {"type", items[i].type},
          {"text", items[i].text},
          {"date", items[i].date},
          {"link", items[i].link},
      });
    }
    send_json(res, 200, {{"notifications", arr}}, cors);
  });

  server.Get("/api/analytics", [&db_conn, &db_mutex, cors,
                                secret](const httplib::Request &req,
                                        httplib::Response &res) {
    UserId uid = 0;
    if (!require_auth(req, res, secret, cors, uid))
      return;

    GroupId filter_group_id = 0;
    if (req.has_param("groupId")) {
      const std::string raw_gid = req.get_param_value("groupId");
      if (!raw_gid.empty() && raw_gid != "all" &&
          !parse_u64_param(raw_gid, filter_group_id)) {
        send_error(res, 400, "Invalid groupId filter.", cors);
        return;
      }
    }
    const std::string range =
        req.has_param("range") ? req.get_param_value("range") : "all";
    const std::string cutoff_date = cutoff_date_for_range(range);

    std::lock_guard<std::mutex> lock(db_mutex);
    storage::MySqlGroupRepository groups_repo(db_conn);
    storage::MySqlExpenseRepository expenses_repo(db_conn);
    storage::MySqlUserRepository users_repo(db_conn);

    const auto groups = groups_repo.list_for_user(uid);
    std::vector<Expense> all_expenses;
    std::vector<UserId> all_uids = {uid};
    std::unordered_map<GroupId, std::string> group_names;
    nlohmann::json available_groups = nlohmann::json::array();
    for (const auto &g : groups) {
      group_names[g.id] = g.name;
      available_groups.push_back({{"id", g.id}, {"name", g.name}});
      if (filter_group_id != 0 && g.id != filter_group_id)
        continue;
      all_uids.insert(all_uids.end(), g.member_ids.begin(), g.member_ids.end());
      for (const auto &e : expenses_repo.list_by_group(g.id)) {
        if (!cutoff_date.empty() && e.expense_date < cutoff_date)
          continue;
        all_expenses.push_back(e);
      }
    }
    const auto users_map = build_user_map(users_repo, all_uids);

    const auto report = AnalyticsEngine::build_report(all_expenses, uid);

    nlohmann::json monthly = nlohmann::json::array();
    for (const auto &m : report.monthly) {
      monthly.push_back({
          {"month", m.month},
          {"totalCents", m.total_cents},
          {"userShareCents", m.user_share_cents},
          {"total", static_cast<double>(m.total_cents) / 100.0},
          {"yourShare", static_cast<double>(m.user_share_cents) / 100.0},
      });
    }
    nlohmann::json cats = nlohmann::json::array();
    for (const auto &c : report.by_category) {
      cats.push_back({
          {"category", c.category},
          {"totalCents", c.total_cents},
          {"total", static_cast<double>(c.total_cents) / 100.0},
          {"count", c.expense_count},
      });
    }
    nlohmann::json members = nlohmann::json::array();
    for (const auto &mb : report.by_member) {
      members.push_back({
          {"userId", mb.user_id},
          {"userName", lookup_name(users_map, mb.user_id)},
          {"paidCents", mb.paid_cents},
          {"fairShareCents", mb.fair_share_cents},
          {"paid", static_cast<double>(mb.paid_cents) / 100.0},
          {"fairShare", static_cast<double>(mb.fair_share_cents) / 100.0},
      });
    }
    nlohmann::json groups_json = nlohmann::json::array();
    for (const auto &gr : report.by_group) {
      groups_json.push_back({
          {"groupId", gr.group_id},
          {"groupName",
           group_names.count(gr.group_id) ? group_names[gr.group_id] : "Group"},
          {"totalCents", gr.total_cents},
          {"total", static_cast<double>(gr.total_cents) / 100.0},
          {"expenseCount", gr.expense_count},
      });
    }

    send_json(res, 200,
              {{"grandTotalCents", report.grand_total_cents},
               {"viewerTotalShareCents", report.viewer_total_share_cents},
               {"groups", available_groups},
               {"monthly", monthly},
               {"byCategory", cats},
               {"byMember", members},
               {"byGroup", groups_json}},
              cors);
  });
}

} // namespace api
} // namespace trackbuddy
