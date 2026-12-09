#ifndef TRACKBUDDY_ANALYTICS_HPP
#define TRACKBUDDY_ANALYTICS_HPP

#include <cstddef>
#include <string>
#include <vector>

#include "trackbuddy/models.hpp"

namespace trackbuddy {

struct MonthlySpendPoint {
  std::string month;  // YYYY-MM
  Cents total_cents = 0;
  Cents user_share_cents = 0;
};

struct CategorySpend {
  std::string category;
  Cents total_cents = 0;
  std::size_t expense_count = 0;
};

struct MemberSpend {
  UserId user_id = 0;
  Cents paid_cents = 0;
  Cents fair_share_cents = 0;
};

struct GroupSpendSummary {
  GroupId group_id = 0;
  Cents total_cents = 0;
  std::size_t expense_count = 0;
};

struct AnalyticsReport {
  Cents grand_total_cents = 0;
  Cents viewer_total_share_cents = 0;
  std::vector<MonthlySpendPoint> monthly;
  std::vector<CategorySpend> by_category;
  std::vector<MemberSpend> by_member;
  std::vector<GroupSpendSummary> by_group;
};

class AnalyticsEngine {
 public:
  /**
   * Aggregates monthly spending, category totals, per-member contributions,
   * and per-group totals from a collection of expenses.
   */
  static AnalyticsReport build_report(
      const std::vector<Expense>& expenses,
      UserId viewer_user_id = 0);
};

}  // namespace trackbuddy

#endif  // TRACKBUDDY_ANALYTICS_HPP
