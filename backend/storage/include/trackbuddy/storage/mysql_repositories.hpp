#ifndef TRACKBUDDY_STORAGE_MYSQL_REPOSITORIES_HPP
#define TRACKBUDDY_STORAGE_MYSQL_REPOSITORIES_HPP

#include "trackbuddy/storage/mysql_connection.hpp"
#include "trackbuddy/storage/repositories.hpp"

namespace trackbuddy {
namespace storage {

class MySqlUserRepository : public IUserRepository {
public:
  explicit MySqlUserRepository(MySqlConnection &conn) : conn_(conn) {}

  UserId create_user(const std::string &name, const std::string &email,
                     const std::string &password_hash,
                     const std::string &default_currency = "USD",
                     Cents monthly_budget_cents = 0) override;
  bool find_by_email(const std::string &email, UserRecord &out) override;
  bool find_by_id(UserId id, User &out) override;
  std::vector<User> list_by_ids(const std::vector<UserId> &ids) override;
  std::vector<User> search_users(const std::string &query) override;
  void update_profile(UserId id, const std::string &name,
                      const std::string &currency,
                      Cents monthly_budget_cents) override;
  void update_password(UserId id, const std::string &password_hash) override;
  void create_password_reset(UserId id, const std::string &token_hash) override;
  bool reset_password_with_token(UserId id, const std::string &token_hash,
                                 const std::string &password_hash) override;

private:
  MySqlConnection &conn_;
};

class MySqlGroupRepository : public IGroupRepository {
public:
  explicit MySqlGroupRepository(MySqlConnection &conn) : conn_(conn) {}

  GroupId create_group(const std::string &name, GroupCategory category,
                       UserId creator_id, const std::vector<UserId> &member_ids,
                       Cents budget_cents = 0,
                       SplitType default_split_type = SplitType::Equal) override;
  std::vector<Group> list_for_user(UserId user_id) override;
  bool find_by_id(GroupId group_id, Group &out) override;
  void update_budget(GroupId group_id, Cents budget_cents) override;
  void update_status(GroupId group_id, GroupStatus status) override;
  void delete_group(GroupId group_id) override;
  void add_member(GroupId group_id, UserId user_id,
                  const std::string &role = "member") override;
  void remove_member(GroupId group_id, UserId user_id) override;

private:
  MySqlConnection &conn_;
};

class MySqlExpenseRepository : public IExpenseRepository {
public:
  explicit MySqlExpenseRepository(MySqlConnection &conn) : conn_(conn) {}

  ExpenseId create_expense(const Expense &expense) override;
  void update_expense(const Expense &expense) override;
  std::vector<Expense> list_by_group(GroupId group_id) override;
  bool find_by_id(ExpenseId expense_id, Expense &out) override;
  void delete_expense(ExpenseId expense_id) override;

private:
  MySqlConnection &conn_;
};

class MySqlSettlementRepository : public ISettlementRepository {
public:
  explicit MySqlSettlementRepository(MySqlConnection &conn) : conn_(conn) {}

  std::uint64_t record_settlement(const Settlement &settlement) override;
  bool find_by_id(std::uint64_t settlement_id, Settlement &out) override;
  std::vector<Settlement> list_by_group(GroupId group_id) override;
  std::vector<Settlement> list_for_user(UserId user_id) override;
  void mark_settled(std::uint64_t settlement_id) override;

private:
  MySqlConnection &conn_;
};

} // namespace storage
} // namespace trackbuddy

#endif // TRACKBUDDY_STORAGE_MYSQL_REPOSITORIES_HPP
