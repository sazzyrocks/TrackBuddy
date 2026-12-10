#ifndef TRACKBUDDY_API_AUTH_SERVICE_HPP
#define TRACKBUDDY_API_AUTH_SERVICE_HPP

#include <string>

#include "trackbuddy/models.hpp"

namespace trackbuddy {
namespace api {

class AuthService {
 public:
  static std::string hash_password(const std::string& password);
  static bool verify_password(const std::string& password, const std::string& stored_hash);

  static std::string issue_jwt(
      UserId user_id,
      const std::string& email,
      const std::string& secret,
      unsigned int expires_hours);

  static bool verify_jwt(
      const std::string& token,
      const std::string& secret,
      UserId& out_user_id);

  static std::string generate_reset_token();
  static std::string sha256_hex(const std::string& input);
};

}  // namespace api
}  // namespace trackbuddy

#endif  // TRACKBUDDY_API_AUTH_SERVICE_HPP
