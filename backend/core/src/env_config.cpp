#include "trackbuddy/env_config.hpp"

#include <cctype>
#include <cstdlib>
#include <fstream>
#include <stdexcept>

namespace trackbuddy {
namespace {

std::string trim(const std::string& value) {
  std::size_t start = 0;
  while (start < value.size() && std::isspace(static_cast<unsigned char>(value[start]))) {
    ++start;
  }
  std::size_t end = value.size();
  while (end > start && std::isspace(static_cast<unsigned char>(value[end - 1]))) {
    --end;
  }
  return value.substr(start, end - start);
}

std::string strip_quotes(const std::string& value) {
  if (value.size() >= 2) {
    const char first = value.front();
    const char last = value.back();
    if ((first == '"' && last == '"') || (first == '\'' && last == '\'')) {
      return value.substr(1, value.size() - 2);
    }
  }
  return value;
}

std::string get_setting(
    const std::unordered_map<std::string, std::string>& file_vars,
    const std::string& key,
    const std::string& fallback = "") {
  if (const char* env_val = std::getenv(key.c_str())) {
    if (*env_val != '\0') {
      return std::string(env_val);
    }
  }
  const auto it = file_vars.find(key);
  if (it != file_vars.end()) {
    return it->second;
  }
  return fallback;
}

unsigned int parse_uint_setting(const std::string& raw, const std::string& key) {
  try {
    const unsigned long parsed = std::stoul(raw);
    return static_cast<unsigned int>(parsed);
  } catch (const std::exception&) {
    throw std::runtime_error("Invalid unsigned integer for config key: " + key);
  }
}

}  // namespace

std::unordered_map<std::string, std::string> parse_env_file(const std::string& path) {
  std::unordered_map<std::string, std::string> values;
  std::ifstream input(path);
  if (!input.is_open()) {
    return values;
  }

  std::string line;
  while (std::getline(input, line)) {
    const std::string cleaned = trim(line);
    if (cleaned.empty() || cleaned[0] == '#') {
      continue;
    }

    const std::size_t eq_pos = cleaned.find('=');
    if (eq_pos == std::string::npos) {
      continue;
    }

    const std::string key = trim(cleaned.substr(0, eq_pos));
    const std::string val = strip_quotes(trim(cleaned.substr(eq_pos + 1)));
    if (!key.empty()) {
      values[key] = val;
    }
  }

  return values;
}

AppConfig load_app_config(const std::string& env_path) {
  const auto file_vars = parse_env_file(env_path);

  AppConfig cfg;
  cfg.db.host = get_setting(file_vars, "DB_HOST", "127.0.0.1");
  cfg.db.port = parse_uint_setting(get_setting(file_vars, "DB_PORT", "3306"), "DB_PORT");
  cfg.db.user = get_setting(file_vars, "DB_USER", "root");
  cfg.db.password = get_setting(file_vars, "DB_PASSWORD");
  cfg.db.name = get_setting(file_vars, "DB_NAME", "trackbuddy");

  cfg.server.host = get_setting(file_vars, "SERVER_HOST", "0.0.0.0");
  cfg.server.port = parse_uint_setting(get_setting(file_vars, "SERVER_PORT", "8080"), "SERVER_PORT");
  cfg.server.cors_origin = get_setting(file_vars, "CORS_ORIGIN", "http://localhost:5173");
  cfg.server.jwt_secret = get_setting(file_vars, "JWT_SECRET");
  cfg.server.jwt_expires_hours = parse_uint_setting(
      get_setting(file_vars, "JWT_EXPIRES_HOURS", "24"), "JWT_EXPIRES_HOURS");

  if (cfg.db.password.empty()) {
    throw std::runtime_error(
        "Missing DB_PASSWORD. Set it in " + env_path + " or as an environment variable.");
  }
  if (cfg.server.jwt_secret.empty()) {
    throw std::runtime_error(
        "Missing JWT_SECRET. Set it in " + env_path + " or as an environment variable.");
  }

  return cfg;
}

}  // namespace trackbuddy
