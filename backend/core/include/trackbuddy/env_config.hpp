#ifndef TRACKBUDDY_ENV_CONFIG_HPP
#define TRACKBUDDY_ENV_CONFIG_HPP

#include <string>
#include <unordered_map>

namespace trackbuddy {

struct DatabaseConfig {
  std::string host;
  unsigned int port;
  std::string user;
  std::string password;
  std::string name;
};

struct ServerConfig {
  std::string host;
  unsigned int port;
  std::string cors_origin;
  std::string jwt_secret;
  unsigned int jwt_expires_hours;
};

struct AppConfig {
  DatabaseConfig db;
  ServerConfig server;
};

/**
 * Loads KEY=VALUE pairs from a .env file into a map without overwriting
 * variables already set in the process environment.
 */
std::unordered_map<std::string, std::string> parse_env_file(const std::string& path);

/**
 * Builds AppConfig from OS environment variables with fallback to `env_path`.
 * Throws std::runtime_error if required secrets (e.g., DB_PASSWORD, JWT_SECRET) are missing.
 */
AppConfig load_app_config(const std::string& env_path = "backend/.env");

}  // namespace trackbuddy

#endif  // TRACKBUDDY_ENV_CONFIG_HPP
