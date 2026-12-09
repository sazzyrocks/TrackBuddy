#ifndef TRACKBUDDY_API_HTTP_HELPERS_HPP
#define TRACKBUDDY_API_HTTP_HELPERS_HPP

#include <httplib.h>
#include <nlohmann/json.hpp>

#include <string>

#include "trackbuddy/api/auth_service.hpp"
#include "trackbuddy/models.hpp"

namespace trackbuddy {
namespace api {

inline void apply_cors(httplib::Response& res, const std::string& cors_origin) {
  res.set_header("Access-Control-Allow-Origin", cors_origin);
  res.set_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.set_header("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

inline void send_json(
    httplib::Response& res,
    int status,
    const nlohmann::json& payload,
    const std::string& cors_origin) {
  apply_cors(res, cors_origin);
  res.status = status;
  res.set_content(payload.dump(), "application/json");
}

inline void send_error(
    httplib::Response& res,
    int status,
    const std::string& message,
    const std::string& cors_origin) {
  send_json(res, status, nlohmann::json{{"error", message}}, cors_origin);
}

inline bool require_auth(
    const httplib::Request& req,
    httplib::Response& res,
    const std::string& jwt_secret,
    const std::string& cors_origin,
    UserId& out_user_id) {
  const auto auth = req.get_header_value("Authorization");
  const std::string prefix = "Bearer ";
  if (auth.rfind(prefix, 0) != 0) {
    send_error(res, 401, "Missing or invalid Authorization header.", cors_origin);
    return false;
  }
  const std::string token = auth.substr(prefix.size());
  if (!AuthService::verify_jwt(token, jwt_secret, out_user_id)) {
    send_error(res, 401, "Invalid or expired token.", cors_origin);
    return false;
  }
  return true;
}

}  // namespace api
}  // namespace trackbuddy

#endif  // TRACKBUDDY_API_HTTP_HELPERS_HPP
