#ifndef TRACKBUDDY_STORAGE_REPOSITORIES_HPP
#define TRACKBUDDY_STORAGE_REPOSITORIES_HPP

#include <string>
#include <vector>

#include "trackbuddy/models.hpp"

namespace trackbuddy {
namespace storage {

struct UserRecord {
  User user;
  std::string password_hash;
};

class IUserRepository {
public:
  virtual ~IUserRepository() = default;
  virtual UserId create_user(const std::string &name, const std::string &email,
                             const std::string &password_hash,
                             const std::string &default_currency = "USD",
                             Cents monthly_budget_cents = 0) = 0;
  virtual bool find_by_email(const std::string &email, UserRecord &out) = 0;
  virtual bool find_by_id(UserId id, User &out) = 0;
  virtual std::vector<User> list_by_ids(const std::vector<UserId> &ids) = 0;
  virtual std::vector<User> search_users(const std::string &query) = 0;
  virtual void update_profile(UserId id, const std::string &name,
                              const std::string &currency,
                              Cents monthly_budget_cents) = 0;
  virtual void update_password(UserId id, const std::string &password_hash) = 0;
  virtual void create_password_reset(UserId id,
                                     const std::string &token_hash) = 0;
  virtual bool reset_password_with_token(UserId id,
                                         const std::string &token_hash,
                                         const std::string &password_hash) = 0;
};

class IGroupRepository {
public:
  virtual ~IGroupRepository() = default;
  virtual GroupId create_group(const std::string &name, GroupCategory category,
                               UserId creator_id,
                               const std::vector<UserId> &member_ids,
                               Cents budget_cents = 0,
                               SplitType default_split_type = SplitType::Equal) = 0;
  virtual std::vector<Group> list_for_user(UserId user_id) = 0;
  virtual bool find_by_id(GroupId group_id, Group &out) = 0;
  virtual void update_budget(GroupId group_id, Cents budget_cents) = 0;
  virtual void update_status(GroupId group_id, GroupStatus status) = 0;
  virtual void delete_group(GroupId group_id) = 0;
  virtual void add_member(GroupId group_id, UserId user_id,
                          const std::string &role = "member") = 0;
  virtual void remove_member(GroupId group_id, UserId user_id) = 0;
};

class IExpenseRepository {
public:
  virtual ~IExpenseRepository() = default;
  virtual ExpenseId create_expense(const Expense &expense) = 0;
  virtual void update_expense(const Expense &expense) = 0;
  virtual std::vector<Expense> list_by_group(GroupId group_id) = 0;
  virtual bool find_by_id(ExpenseId expense_id, Expense &out) = 0;
  virtual void delete_expense(ExpenseId expense_id) = 0;
};

class ISettlementRepository {
public:
  virtual ~ISettlementRepository() = default;
  virtual std::uint64_t record_settlement(const Settlement &settlement) = 0;
  virtual bool find_by_id(std::uint64_t settlement_id, Settlement &out) = 0;
  virtual std::vector<Settlement> list_by_group(GroupId group_id) = 0;
  virtual std::vector<Settlement> list_for_user(UserId user_id) = 0;
  virtual void mark_settled(std::uint64_t settlement_id) = 0;
};

} // namespace storage
} // namespace trackbuddy

#endif // TRACKBUDDY_STORAGE_REPOSITORIES_HPP
