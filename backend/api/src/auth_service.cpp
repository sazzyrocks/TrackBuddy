#include "trackbuddy/api/auth_service.hpp"

#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/hmac.h>
#include <openssl/rand.h>

#include <cstdint>
#include <ctime>
#include <iomanip>
#include <nlohmann/json.hpp>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace trackbuddy {
namespace api {
namespace {

constexpr int kPbkdf2Iterations = 100000;
constexpr std::size_t kSaltBytes = 16;
constexpr std::size_t kHashBytes = 32;

std::string to_hex(const unsigned char* data, std::size_t len) {
  std::ostringstream oss;
  for (std::size_t i = 0; i < len; ++i) {
    oss << std::hex << std::setw(2) << std::setfill('0') << static_cast<int>(data[i]);
  }
  return oss.str();
}

bool from_hex(const std::string& hex, std::vector<unsigned char>& out) {
  if (hex.size() % 2 != 0) return false;
  out.clear();
  out.reserve(hex.size() / 2);
  for (std::size_t i = 0; i < hex.size(); i += 2) {
    try {
      const unsigned long byte = std::stoul(hex.substr(i, 2), nullptr, 16);
      out.push_back(static_cast<unsigned char>(byte));
    } catch (...) {
      return false;
    }
  }
  return true;
}

std::string base64url_encode(const std::string& input) {
  static const char kAlphabet[] =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string out;
  int val = 0;
  int valb = -6;
  for (unsigned char c : input) {
    val = (val << 8) + c;
    valb += 8;
    while (valb >= 0) {
      out.push_back(kAlphabet[(val >> valb) & 0x3F]);
      valb -= 6;
    }
  }
  if (valb > -6) {
    out.push_back(kAlphabet[((val << 8) >> (valb + 8)) & 0x3F]);
  }
  for (char& ch : out) {
    if (ch == '+') ch = '-';
    else if (ch == '/') ch = '_';
  }
  return out;
}

bool base64url_decode(const std::string& input, std::string& out) {
  std::vector<int> table(256, -1);
  static const char kAlphabet[] =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (int i = 0; i < 64; ++i) {
    table[static_cast<unsigned char>(kAlphabet[i])] = i;
  }
  table[static_cast<unsigned char>('-')] = 62;
  table[static_cast<unsigned char>('_')] = 63;

  out.clear();
  int val = 0;
  int valb = -8;
  for (unsigned char c : input) {
    if (c == '=') break;
    if (table[c] == -1) return false;
    val = (val << 6) + table[c];
    valb += 6;
    if (valb >= 0) {
      out.push_back(static_cast<char>((val >> valb) & 0xFF));
      valb -= 8;
    }
  }
  return true;
}

std::string hmac_sha256_raw(const std::string& key, const std::string& data) {
  unsigned char digest[EVP_MAX_MD_SIZE];
  unsigned int digest_len = 0;
  if (!HMAC(
          EVP_sha256(),
          key.data(),
          static_cast<int>(key.size()),
          reinterpret_cast<const unsigned char*>(data.data()),
          data.size(),
          digest,
          &digest_len)) {
    throw std::runtime_error("HMAC-SHA256 failed.");
  }
  return std::string(reinterpret_cast<const char*>(digest), digest_len);
}

}  // namespace

std::string AuthService::hash_password(const std::string& password) {
  std::vector<unsigned char> salt(kSaltBytes);
  if (RAND_bytes(salt.data(), static_cast<int>(salt.size())) != 1) {
    throw std::runtime_error("Failed to generate random salt.");
  }

  std::vector<unsigned char> derived(kHashBytes);
  if (PKCS5_PBKDF2_HMAC(
          password.data(),
          static_cast<int>(password.size()),
          salt.data(),
          static_cast<int>(salt.size()),
          kPbkdf2Iterations,
          EVP_sha256(),
          static_cast<int>(derived.size()),
          derived.data()) != 1) {
    throw std::runtime_error("PBKDF2 hashing failed.");
  }

  return "pbkdf2_sha256$" + to_hex(salt.data(), salt.size()) + "$" +
         to_hex(derived.data(), derived.size());
}

bool AuthService::verify_password(const std::string& password, const std::string& stored_hash) {
  const std::string prefix = "pbkdf2_sha256$";
  if (stored_hash.rfind(prefix, 0) != 0) return false;

  const std::size_t second_dollar = stored_hash.find('$', prefix.size());
  if (second_dollar == std::string::npos) return false;

  std::vector<unsigned char> salt;
  std::vector<unsigned char> expected;
  if (!from_hex(stored_hash.substr(prefix.size(), second_dollar - prefix.size()), salt)) {
    return false;
  }
  if (!from_hex(stored_hash.substr(second_dollar + 1), expected) || expected.empty()) {
    return false;
  }

  std::vector<unsigned char> actual(expected.size());
  if (PKCS5_PBKDF2_HMAC(
          password.data(),
          static_cast<int>(password.size()),
          salt.data(),
          static_cast<int>(salt.size()),
          kPbkdf2Iterations,
          EVP_sha256(),
          static_cast<int>(actual.size()),
          actual.data()) != 1) {
    return false;
  }

  return CRYPTO_memcmp(actual.data(), expected.data(), expected.size()) == 0;
}

std::string AuthService::issue_jwt(
    UserId user_id,
    const std::string& email,
    const std::string& secret,
    unsigned int expires_hours) {
  const std::time_t now = std::time(nullptr);
  const std::time_t exp = now + static_cast<std::time_t>(expires_hours) * 3600;

  const nlohmann::json header = {{"alg", "HS256"}, {"typ", "JWT"}};
  const nlohmann::json payload = {
      {"sub", user_id},
      {"email", email},
      {"iat", static_cast<std::int64_t>(now)},
      {"exp", static_cast<std::int64_t>(exp)},
  };

  const std::string signing_input =
      base64url_encode(header.dump()) + "." + base64url_encode(payload.dump());
  const std::string sig = base64url_encode(hmac_sha256_raw(secret, signing_input));
  return signing_input + "." + sig;
}

bool AuthService::verify_jwt(
    const std::string& token,
    const std::string& secret,
    UserId& out_user_id) {
  try {
    const std::size_t dot1 = token.find('.');
    if (dot1 == std::string::npos) return false;
    const std::size_t dot2 = token.find('.', dot1 + 1);
    if (dot2 == std::string::npos) return false;
    if (token.find('.', dot2 + 1) != std::string::npos) return false;

    std::string header_json;
    if (!base64url_decode(token.substr(0, dot1), header_json)) {
      return false;
    }
    const auto header = nlohmann::json::parse(header_json);
    if (header.value("alg", std::string{}) != "HS256" ||
        header.value("typ", std::string{}) != "JWT") {
      return false;
    }

    const std::string signing_input = token.substr(0, dot2);
    const std::string sig_b64 = token.substr(dot2 + 1);
    const std::string expected_sig_b64 = base64url_encode(hmac_sha256_raw(secret, signing_input));

    if (sig_b64.size() != expected_sig_b64.size()) return false;
    if (CRYPTO_memcmp(sig_b64.data(), expected_sig_b64.data(), sig_b64.size()) != 0) {
      return false;
    }

    std::string payload_json;
    if (!base64url_decode(token.substr(dot1 + 1, dot2 - dot1 - 1), payload_json)) {
      return false;
    }

    const auto parsed = nlohmann::json::parse(payload_json);
    const std::int64_t exp = parsed.at("exp").get<std::int64_t>();
    if (std::time(nullptr) >= exp) return false;
    out_user_id = parsed.at("sub").get<UserId>();
    return out_user_id != 0;
  } catch (...) {
    return false;
  }
}

std::string AuthService::generate_reset_token() {
  unsigned char bytes[32];
  if (RAND_bytes(bytes, sizeof(bytes)) != 1) {
    throw std::runtime_error("Failed to generate random reset token.");
  }
  return to_hex(bytes, sizeof(bytes));
}

std::string AuthService::sha256_hex(const std::string& input) {
  unsigned char digest[EVP_MAX_MD_SIZE];
  unsigned int digest_len = 0;
  if (EVP_Digest(input.data(), input.size(), digest, &digest_len, EVP_sha256(), nullptr) != 1) {
    throw std::runtime_error("SHA-256 digest failed.");
  }
  return to_hex(digest, digest_len);
}

}  // namespace api
}  // namespace trackbuddy
