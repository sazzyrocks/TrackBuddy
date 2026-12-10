#ifndef TRACKBUDDY_MODELS_HPP
#define TRACKBUDDY_MODELS_HPP

#include <cstdint>
#include <string>
#include <vector>

namespace trackbuddy {

using UserId = std::uint64_t;
using GroupId = std::uint64_t;
using ExpenseId = std::uint64_t;
using Cents = std::int64_t;

enum class GroupCategory { Trips, Home, Friends, Events };

enum class SplitType { Equal, Exact, Percent };

enum class SettlementStatus { Pending, Settled };

enum class GroupStatus { Active, Settled };

struct User {
  UserId id = 0;
  std::string name;
  std::string email;
  std::string default_currency = "USD";
  Cents monthly_budget_cents = 0;  // 0 = unset
};

struct Group {
  GroupId id = 0;
  std::string name;
  GroupCategory category = GroupCategory::Friends;
  UserId created_by = 0;
  Cents budget_cents = 0;  // 0 = unset
  GroupStatus status = GroupStatus::Active;
  SplitType default_split_type = SplitType::Equal;
  std::string settled_at;
  std::vector<UserId> member_ids;
};

struct SplitShare {
  UserId user_id = 0;
  Cents share_cents = 0;
  std::uint32_t percentage_bps = 0; // 10000 = 100.00%
};

struct Expense {
  ExpenseId id = 0;
  GroupId group_id = 0;
  UserId paid_by = 0;
  std::string title;
  std::string description;
  Cents amount_cents = 0;
  std::string category = "General";
  SplitType split_type = SplitType::Equal;
  std::string expense_date; // YYYY-MM-DD
  std::vector<SplitShare> splits;
};

struct Settlement {
  std::uint64_t id = 0;
  GroupId group_id = 0;
  UserId from_user_id = 0;
  UserId to_user_id = 0;
  Cents amount_cents = 0;
  SettlementStatus status = SettlementStatus::Settled;
  std::string note;
  std::string created_at;
};

struct MemberBalance {
  UserId user_id = 0;
  Cents total_paid_cents = 0;
  Cents total_owed_cents = 0;
  Cents net_cents = 0; // > 0: receivable, < 0: payable
};

struct SimplifiedTransfer {
  UserId from_user_id = 0;
  UserId to_user_id = 0;
  Cents amount_cents = 0;
};

} // namespace trackbuddy

#endif // TRACKBUDDY_MODELS_HPP
