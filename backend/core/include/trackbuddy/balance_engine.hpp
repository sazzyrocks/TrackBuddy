#ifndef TRACKBUDDY_BALANCE_ENGINE_HPP
#define TRACKBUDDY_BALANCE_ENGINE_HPP

#include <vector>

#include "trackbuddy/models.hpp"

namespace trackbuddy {

class BalanceEngine {
 public:
  /**
   * Computes per-member paid, owed, and net balances across a group's expenses
   * and settled repayments. Preserves the zero-sum invariant when expense splits
   * equal expense totals.
   */
  static std::vector<MemberBalance> calculate_group_balances(
      const std::vector<UserId>& member_ids,
      const std::vector<Expense>& expenses,
      const std::vector<Settlement>& settlements);
};

}  // namespace trackbuddy

#endif  // TRACKBUDDY_BALANCE_ENGINE_HPP
