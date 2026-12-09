#include "trackbuddy/analytics.hpp"

#include <algorithm>
#include <map>

namespace trackbuddy {
namespace {

std::string extract_year_month(const std::string& iso_date) {
  if (iso_date.size() >= 7) {
    return iso_date.substr(0, 7);
  }
  return "Unknown";
}

}  // namespace

AnalyticsReport AnalyticsEngine::build_report(
    const std::vector<Expense>& expenses,
    UserId viewer_user_id) {
  AnalyticsReport report;

  std::map<std::string, MonthlySpendPoint> monthly_map;
  std::map<std::string, CategorySpend> category_map;
  std::map<UserId, MemberSpend> member_map;
  std::map<GroupId, GroupSpendSummary> group_map;

  for (const auto& exp : expenses) {
    report.grand_total_cents += exp.amount_cents;

    // Monthly aggregation
    const std::string month_key = extract_year_month(exp.expense_date);
    auto& month_entry = monthly_map[month_key];
    month_entry.month = month_key;
    month_entry.total_cents += exp.amount_cents;

    // Category aggregation
    const std::string cat_key = exp.category.empty() ? "General" : exp.category;
    auto& cat_entry = category_map[cat_key];
    cat_entry.category = cat_key;
    cat_entry.total_cents += exp.amount_cents;
    cat_entry.expense_count += 1;

    // Group aggregation
    auto& grp_entry = group_map[exp.group_id];
    grp_entry.group_id = exp.group_id;
    grp_entry.total_cents += exp.amount_cents;
    grp_entry.expense_count += 1;

    // Member paid contribution
    if (exp.paid_by != 0) {
      auto& payer = member_map[exp.paid_by];
      payer.user_id = exp.paid_by;
      payer.paid_cents += exp.amount_cents;
    }

    // Per-member fair share & viewer share
    for (const auto& split : exp.splits) {
      if (split.user_id == 0) continue;
      auto& member = member_map[split.user_id];
      member.user_id = split.user_id;
      member.fair_share_cents += split.share_cents;

      if (viewer_user_id != 0 && split.user_id == viewer_user_id) {
        month_entry.user_share_cents += split.share_cents;
        report.viewer_total_share_cents += split.share_cents;
      }
    }
  }

  for (const auto& kv : monthly_map) {
    report.monthly.push_back(kv.second);
  }
  for (const auto& kv : category_map) {
    report.by_category.push_back(kv.second);
  }
  std::sort(
      report.by_category.begin(),
      report.by_category.end(),
      [](const CategorySpend& a, const CategorySpend& b) {
        return a.total_cents > b.total_cents;
      });

  for (const auto& kv : member_map) {
    report.by_member.push_back(kv.second);
  }
  for (const auto& kv : group_map) {
    report.by_group.push_back(kv.second);
  }

  return report;
}

}  // namespace trackbuddy
