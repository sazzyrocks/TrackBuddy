#include <cassert>
#include <iostream>
#include <limits>
#include <map>
#include <stdexcept>
#include <vector>

#include "trackbuddy/analytics.hpp"
#include "trackbuddy/balance_engine.hpp"
#include "trackbuddy/debt_simplifier.hpp"
#include "trackbuddy/models.hpp"
#include "trackbuddy/splitter.hpp"

using namespace trackbuddy;

namespace {

void test_equal_split_penny_remainder() {
  std::vector<SplitParticipantInput> members = {
      {1, 0, 0},
      {2, 0, 0},
      {3, 0, 0},
  };
  const auto shares = SplitCalculator::compute(10000, SplitType::Equal, members);
  assert(shares.size() == 3);
  assert(shares[0].share_cents == 3334);
  assert(shares[1].share_cents == 3333);
  assert(shares[2].share_cents == 3333);

  Cents total = 0;
  for (const auto& s : shares) total += s.share_cents;
  assert(total == 10000);
}

void test_exact_split_validation() {
  std::vector<SplitParticipantInput> valid = {
      {1, 6000, 0},
      {2, 4000, 0},
  };
  const auto shares = SplitCalculator::compute(10000, SplitType::Exact, valid);
  assert(shares[0].share_cents == 6000);
  assert(shares[1].share_cents == 4000);

  bool threw = false;
  try {
    std::vector<SplitParticipantInput> invalid = {
        {1, 5000, 0},
        {2, 4000, 0},
    };
    SplitCalculator::compute(10000, SplitType::Exact, invalid);
  } catch (const std::invalid_argument&) {
    threw = true;
  }
  assert(threw);
}

void test_percent_split_largest_remainder() {
  // $162.00 split 33.34%, 33.33%, 33.33% -> 16200 * 3334 / 10000 = 5401.08
  // 16200 * 3333 / 10000 = 5399.46 -> largest remainders go to indices 1 and 2?
  // Wait: 5401 + 5399 + 5399 = 16199 -> leftover 1 cent goes to largest fractional remainder (0.46).
  std::vector<SplitParticipantInput> members = {
      {1, 0, 3334},
      {2, 0, 3333},
      {3, 0, 3333},
  };
  const auto shares = SplitCalculator::compute(16200, SplitType::Percent, members);
  Cents sum = 0;
  for (const auto& s : shares) sum += s.share_cents;
  assert(sum == 16200);
  assert(shares[0].share_cents == 5401);
  assert(shares[1].share_cents == 5400);
  assert(shares[2].share_cents == 5399);
}

void test_excluded_member_and_balance_engine() {
  // Group members: 1, 2, 3, 4.
  // Expense 1: $840.00 paid by 1, split equally among all 4 ($210 each).
  // Expense 2: $120.00 paid by 4, member 2 excluded -> split among 1, 3, 4 ($40 each).
  // Settlement: member 3 pays member 1 $100.00.
  Expense e1;
  e1.id = 1;
  e1.group_id = 1;
  e1.paid_by = 1;
  e1.amount_cents = 84000;
  e1.splits = SplitCalculator::compute(84000, SplitType::Equal, {{1, 0, 0}, {2, 0, 0}, {3, 0, 0}, {4, 0, 0}});

  Expense e2;
  e2.id = 2;
  e2.group_id = 1;
  e2.paid_by = 4;
  e2.amount_cents = 12000;
  e2.splits = SplitCalculator::compute(12000, SplitType::Equal, {{1, 0, 0}, {3, 0, 0}, {4, 0, 0}});

  Settlement s1;
  s1.id = 1;
  s1.group_id = 1;
  s1.from_user_id = 3;
  s1.to_user_id = 1;
  s1.amount_cents = 10000;
  s1.status = SettlementStatus::Settled;

  const auto balances = BalanceEngine::calculate_group_balances({1, 2, 3, 4}, {e1, e2}, {s1});
  assert(balances.size() == 4);

  // User 1: paid 84000, owed (21000+4000=25000), received 10000 => net +49000
  // User 2: paid 0, owed 21000 => net -21000
  // User 3: paid 0, owed (21000+4000=25000), paid settlement 10000 => net -15000
  // User 4: paid 12000, owed (21000+4000=25000) => net -13000
  assert(balances[0].net_cents == 49000);
  assert(balances[1].net_cents == -21000);
  assert(balances[2].net_cents == -15000);
  assert(balances[3].net_cents == -13000);

  const auto simplified = DebtSimplifier::simplify(balances);
  assert(simplified.size() == 3);

  // Verify simplified transfers reproduce exact net positions
  std::map<UserId, Cents> after_settlement;
  for (const auto& b : balances) after_settlement[b.user_id] = b.net_cents;
  for (const auto& t : simplified) {
    assert(t.amount_cents > 0);
    after_settlement[t.from_user_id] += t.amount_cents;
    after_settlement[t.to_user_id] -= t.amount_cents;
  }
  for (const auto& kv : after_settlement) {
    assert(kv.second == 0);
  }
}

void test_cyclic_debt_collapses_to_zero() {
  // 1 -> 2 ($10), 2 -> 3 ($10), 3 -> 1 ($10)
  Expense e1{1, 1, 2, "A", "", 1000, "General", SplitType::Exact, "2026-12-01", {{1, 1000, 0}}};
  Expense e2{2, 1, 3, "B", "", 1000, "General", SplitType::Exact, "2026-12-01", {{2, 1000, 0}}};
  Expense e3{3, 1, 1, "C", "", 1000, "General", SplitType::Exact, "2026-12-01", {{3, 1000, 0}}};

  const auto balances = BalanceEngine::calculate_group_balances({1, 2, 3}, {e1, e2, e3}, {});
  const auto transfers = DebtSimplifier::simplify(balances);
  assert(transfers.empty());
}

void test_analytics_engine() {
  Expense e1{1, 1, 1, "Villa", "", 84000, "Stay", SplitType::Equal, "2026-11-12", {{1, 42000, 0}, {2, 42000, 0}}};
  Expense e2{2, 2, 2, "Dinner", "", 16000, "Dining", SplitType::Equal, "2026-12-05", {{1, 8000, 0}, {2, 8000, 0}}};
  Expense e3{3, 1, 1, "Hotel", "", 20000, "Stay", SplitType::Equal, "2026-12-08", {{1, 10000, 0}, {2, 10000, 0}}};

  const auto report = AnalyticsEngine::build_report({e1, e2, e3}, 1);
  assert(report.grand_total_cents == 120000);
  assert(report.viewer_total_share_cents == 60000);
  assert(report.monthly.size() == 2);
  assert(report.monthly[0].month == "2026-11");
  assert(report.monthly[0].total_cents == 84000);
  assert(report.monthly[1].month == "2026-12");
  assert(report.monthly[1].total_cents == 36000);
  assert(report.monthly[1].user_share_cents == 18000);
  assert(report.by_category.size() == 2);
  assert(report.by_category[0].category == "Stay");
  assert(report.by_category[0].total_cents == 104000);
  assert(report.by_group.size() == 2);
}

void test_exact_split_overflow_guard() {
  bool threw = false;
  try {
    std::vector<SplitParticipantInput> participants = {
        {1, std::numeric_limits<Cents>::max(), 0},
        {2, 1, 0},
    };
    SplitCalculator::compute(1000, SplitType::Exact, participants);
  } catch (const std::invalid_argument&) {
    threw = true;
  }
  assert(threw);
}

void test_percent_split_large_amount_no_overflow() {
  const Cents large_even = std::numeric_limits<Cents>::max() - 1;
  const auto half_shares = SplitCalculator::compute(
      large_even, SplitType::Percent, {{1, 0, 5000}, {2, 0, 5000}});
  assert(half_shares.size() == 2);
  assert(half_shares[0].share_cents == large_even / 2);
  assert(half_shares[1].share_cents == large_even / 2);

  const Cents max_cents = std::numeric_limits<Cents>::max();
  const auto max_shares = SplitCalculator::compute(
      max_cents, SplitType::Percent, {{1, 0, 3334}, {2, 0, 3333}, {3, 0, 3333}});
  assert(max_shares.size() == 3);
  assert(max_shares[0].share_cents > 0);
  assert(max_shares[1].share_cents > 0);
  assert(max_shares[2].share_cents > 0);
  assert(max_shares[0].share_cents + max_shares[1].share_cents ==
         max_cents - max_shares[2].share_cents);
}

}  // namespace

int main() {
  test_equal_split_penny_remainder();
  test_exact_split_validation();
  test_percent_split_largest_remainder();
  test_excluded_member_and_balance_engine();
  test_cyclic_debt_collapses_to_zero();
  test_analytics_engine();
  test_exact_split_overflow_guard();
  test_percent_split_large_amount_no_overflow();

  std::cout << "All 8 TrackBuddy C++ core test suites passed!" << std::endl;
  return 0;
}
