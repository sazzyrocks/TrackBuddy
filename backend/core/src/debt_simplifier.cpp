#include "trackbuddy/debt_simplifier.hpp"

#include <algorithm>
#include <queue>
#include <stdexcept>

namespace trackbuddy {
namespace {

struct LedgerNode {
  Cents amount_cents;
  UserId user_id;

  bool operator<(const LedgerNode& other) const {
    if (amount_cents != other.amount_cents) {
      return amount_cents < other.amount_cents;  // Max-heap by amount
    }
    return user_id > other.user_id;  // Deterministic tie-break: smaller user_id first
  }
};

}  // namespace

std::vector<SimplifiedTransfer> DebtSimplifier::simplify(
    const std::vector<MemberBalance>& balances) {
  Cents total_net = 0;
  std::priority_queue<LedgerNode> creditors;
  std::priority_queue<LedgerNode> debtors;

  for (const auto& b : balances) {
    total_net += b.net_cents;
    if (b.net_cents > 0) {
      creditors.push(LedgerNode{b.net_cents, b.user_id});
    } else if (b.net_cents < 0) {
      debtors.push(LedgerNode{-b.net_cents, b.user_id});
    }
  }

  if (total_net != 0) {
    throw std::invalid_argument("Cannot simplify imbalanced ledger (sum of net balances != 0).");
  }

  std::vector<SimplifiedTransfer> transfers;
  while (!creditors.empty() && !debtors.empty()) {
    const LedgerNode top_creditor = creditors.top();
    creditors.pop();
    const LedgerNode top_debtor = debtors.top();
    debtors.pop();

    const Cents settle_cents = std::min(top_creditor.amount_cents, top_debtor.amount_cents);
    transfers.push_back(SimplifiedTransfer{top_debtor.user_id, top_creditor.user_id, settle_cents});

    if (top_creditor.amount_cents > settle_cents) {
      creditors.push(LedgerNode{top_creditor.amount_cents - settle_cents, top_creditor.user_id});
    }
    if (top_debtor.amount_cents > settle_cents) {
      debtors.push(LedgerNode{top_debtor.amount_cents - settle_cents, top_debtor.user_id});
    }
  }

  return transfers;
}

}  // namespace trackbuddy
