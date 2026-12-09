#include "trackbuddy/balance_engine.hpp"

#include <map>
#include <stdexcept>

namespace trackbuddy {

std::vector<MemberBalance> BalanceEngine::calculate_group_balances(
    const std::vector<UserId>& member_ids,
    const std::vector<Expense>& expenses,
    const std::vector<Settlement>& settlements) {
  std::map<UserId, MemberBalance> ledger;

  auto ensure_member = [&ledger](UserId id) -> MemberBalance& {
    auto it = ledger.find(id);
    if (it == ledger.end()) {
      MemberBalance mb;
      mb.user_id = id;
      it = ledger.emplace(id, mb).first;
    }
    return it->second;
  };

  for (UserId id : member_ids) {
    if (id != 0) ensure_member(id);
  }

  for (const auto& exp : expenses) {
    if (exp.paid_by == 0 || exp.amount_cents <= 0) {
      throw std::invalid_argument("Expense must have valid payer and positive amount.");
    }

    MemberBalance& payer = ensure_member(exp.paid_by);
    payer.total_paid_cents += exp.amount_cents;
    payer.net_cents += exp.amount_cents;

    Cents split_sum = 0;
    for (const auto& split : exp.splits) {
      if (split.user_id == 0 || split.share_cents < 0) {
        throw std::invalid_argument("Invalid split share in expense.");
      }
      MemberBalance& participant = ensure_member(split.user_id);
      participant.total_owed_cents += split.share_cents;
      participant.net_cents -= split.share_cents;
      split_sum += split.share_cents;
    }

    if (split_sum != exp.amount_cents) {
      throw std::invalid_argument("Expense splits do not sum to expense amount.");
    }
  }

  for (const auto& st : settlements) {
    if (st.status != SettlementStatus::Settled) {
      continue;
    }
    if (st.from_user_id == 0 || st.to_user_id == 0 || st.from_user_id == st.to_user_id ||
        st.amount_cents <= 0) {
      throw std::invalid_argument("Invalid settlement entry.");
    }

    // Paying a settlement reduces the sender's debt (increases net) and reduces receiver's credit.
    ensure_member(st.from_user_id).net_cents += st.amount_cents;
    ensure_member(st.to_user_id).net_cents -= st.amount_cents;
  }

  std::vector<MemberBalance> result;
  result.reserve(ledger.size());
  for (const auto& kv : ledger) {
    result.push_back(kv.second);
  }
  return result;
}

}  // namespace trackbuddy
