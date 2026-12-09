#ifndef TRACKBUDDY_DEBT_SIMPLIFIER_HPP
#define TRACKBUDDY_DEBT_SIMPLIFIER_HPP

#include <vector>

#include "trackbuddy/models.hpp"

namespace trackbuddy {

class DebtSimplifier {
 public:
  /**
   * Computes a minimum-transaction settlement plan from net member balances
   * using greedy max-creditor / max-debtor matching in O(N log N).
   * Throws std::invalid_argument if balances do not sum to zero.
   */
  static std::vector<SimplifiedTransfer> simplify(const std::vector<MemberBalance>& balances);
};

}  // namespace trackbuddy

#endif  // TRACKBUDDY_DEBT_SIMPLIFIER_HPP
