#include "trackbuddy/splitter.hpp"

#include <algorithm>
#include <limits>
#include <stdexcept>
#include <unordered_set>

namespace trackbuddy {
namespace {

void validate_common_inputs(
    Cents total_cents,
    const std::vector<SplitParticipantInput>& participants) {
  if (total_cents <= 0) {
    throw std::invalid_argument("Expense amount must be strictly positive.");
  }
  if (participants.empty()) {
    throw std::invalid_argument("At least one participating member is required.");
  }

  std::unordered_set<UserId> seen;
  seen.reserve(participants.size());
  for (const auto& p : participants) {
    if (p.user_id == 0) {
      throw std::invalid_argument("Participant user_id must be non-zero.");
    }
    if (!seen.insert(p.user_id).second) {
      throw std::invalid_argument("Duplicate participant in split input.");
    }
  }
}

std::vector<SplitShare> compute_equal(
    Cents total_cents,
    const std::vector<SplitParticipantInput>& participants) {
  const Cents count = static_cast<Cents>(participants.size());
  const Cents base = total_cents / count;
  const Cents remainder = total_cents % count;

  std::vector<SplitShare> result;
  result.reserve(participants.size());

  for (std::size_t i = 0; i < participants.size(); ++i) {
    SplitShare share;
    share.user_id = participants[i].user_id;
    share.share_cents = base + (static_cast<Cents>(i) < remainder ? 1 : 0);
    share.percentage_bps = 0;
    result.push_back(share);
  }
  return result;
}

std::vector<SplitShare> compute_exact(
    Cents total_cents,
    const std::vector<SplitParticipantInput>& participants) {
  Cents running_sum = 0;
  std::vector<SplitShare> result;
  result.reserve(participants.size());

  for (const auto& p : participants) {
    if (p.exact_cents < 0) {
      throw std::invalid_argument("Exact split share cannot be negative.");
    }
    if (running_sum > std::numeric_limits<Cents>::max() - p.exact_cents) {
      throw std::invalid_argument("Exact split amounts overflow integer limit.");
    }
    running_sum += p.exact_cents;
    SplitShare share;
    share.user_id = p.user_id;
    share.share_cents = p.exact_cents;
    share.percentage_bps = 0;
    result.push_back(share);
  }

  if (running_sum != total_cents) {
    throw std::invalid_argument("Exact split amounts must equal total expense amount.");
  }
  return result;
}

std::vector<SplitShare> compute_percent(
    Cents total_cents,
    const std::vector<SplitParticipantInput>& participants) {
  constexpr std::uint32_t kFullBasisPoints = 10000;
  std::uint64_t bps_sum = 0;
  for (const auto& p : participants) {
    if (p.percentage_bps > kFullBasisPoints ||
        bps_sum > kFullBasisPoints - p.percentage_bps) {
      throw std::invalid_argument("Percentage splits must sum to exactly 100.00% (10000 bps).");
    }
    bps_sum += p.percentage_bps;
  }
  if (bps_sum != kFullBasisPoints) {
    throw std::invalid_argument("Percentage splits must sum to exactly 100.00% (10000 bps).");
  }

  struct RemainderItem {
    std::size_t index;
    Cents remainder_num;  // (total_cents * bps) % 10000
  };

  std::vector<SplitShare> result(participants.size());
  std::vector<RemainderItem> remainders;
  remainders.reserve(participants.size());

  Cents allocated = 0;
  const std::uint64_t total_u = static_cast<std::uint64_t>(total_cents);
  const std::uint64_t total_quot = total_u / kFullBasisPoints;
  const std::uint64_t total_rem = total_u % kFullBasisPoints;

  for (std::size_t i = 0; i < participants.size(); ++i) {
    const auto& p = participants[i];
    // Decompose total_cents = total_quot * 10000 + total_rem so multiplication never overflows.
    const std::uint64_t bps = static_cast<std::uint64_t>(p.percentage_bps);
    const std::uint64_t rem_product = total_rem * bps;
    const Cents floored = static_cast<Cents>(total_quot * bps + (rem_product / kFullBasisPoints));
    const Cents rem = static_cast<Cents>(rem_product % kFullBasisPoints);

    result[i].user_id = p.user_id;
    result[i].share_cents = floored;
    result[i].percentage_bps = p.percentage_bps;

    allocated += floored;
    remainders.push_back(RemainderItem{i, rem});
  }

  Cents leftover = total_cents - allocated;
  std::stable_sort(
      remainders.begin(),
      remainders.end(),
      [](const RemainderItem& a, const RemainderItem& b) {
        return a.remainder_num > b.remainder_num;
      });

  for (std::size_t i = 0; i < remainders.size() && leftover > 0; ++i) {
    result[remainders[i].index].share_cents += 1;
    --leftover;
  }

  return result;
}

}  // namespace

std::vector<SplitShare> SplitCalculator::compute(
    Cents total_cents,
    SplitType split_type,
    const std::vector<SplitParticipantInput>& participants) {
  validate_common_inputs(total_cents, participants);

  switch (split_type) {
    case SplitType::Equal:
      return compute_equal(total_cents, participants);
    case SplitType::Exact:
      return compute_exact(total_cents, participants);
    case SplitType::Percent:
      return compute_percent(total_cents, participants);
  }
  throw std::invalid_argument("Unsupported split type.");
}

}  // namespace trackbuddy
