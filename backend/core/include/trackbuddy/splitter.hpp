#ifndef TRACKBUDDY_SPLITTER_HPP
#define TRACKBUDDY_SPLITTER_HPP

#include <cstdint>
#include <vector>

#include "trackbuddy/models.hpp"

namespace trackbuddy {

struct SplitParticipantInput {
  UserId user_id = 0;
  Cents exact_cents = 0;           // Used when SplitType::Exact
  std::uint32_t percentage_bps = 0;  // Used when SplitType::Percent (10000 = 100%)
};

class SplitCalculator {
 public:
  /**
   * Computes deterministic integer-cent shares for all participating members.
   * Excluded members are simply omitted from `participants`.
   * Guarantees sum(share_cents) == total_cents; throws std::invalid_argument on bad inputs.
   */
  static std::vector<SplitShare> compute(
      Cents total_cents,
      SplitType split_type,
      const std::vector<SplitParticipantInput>& participants);
};

}  // namespace trackbuddy

#endif  // TRACKBUDDY_SPLITTER_HPP
