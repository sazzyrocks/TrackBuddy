#include <httplib.h>

#include <fstream>
#include <iostream>
#include <mutex>
#include <string>

#include "trackbuddy/api/routes.hpp"
#include "trackbuddy/env_config.hpp"
#include "trackbuddy/storage/mysql_connection.hpp"

namespace {

std::string resolve_schema_path() {
  const char* candidates[] = {
      "backend/storage/migrations/001_init.sql",
      "storage/migrations/001_init.sql",
      "../storage/migrations/001_init.sql",
  };
  for (const char* path : candidates) {
    std::ifstream f(path);
    if (f.good()) return path;
  }
  return candidates[0];
}

}  // namespace

int main(int argc, char** argv) {
  const std::string env_path = argc > 1 ? argv[1] : "backend/.env";
  const std::string schema_path = argc > 2 ? argv[2] : resolve_schema_path();

  try {
    const auto config = trackbuddy::load_app_config(env_path);

    trackbuddy::storage::MySqlConnection db_conn;
    db_conn.connect_and_migrate(config.db, schema_path);
    std::cout << "[TrackBuddy] Connected & migrated MySQL database '" << config.db.name << "' on "
              << config.db.host << ":" << config.db.port << std::endl;

    httplib::Server server;
    std::mutex db_mutex;
    trackbuddy::api::register_routes(server, db_conn, db_mutex, config);

    std::cout << "[TrackBuddy] C++ REST server listening on http://" << config.server.host << ":"
              << config.server.port << std::endl;
    if (!server.listen(config.server.host, static_cast<int>(config.server.port))) {
      std::cerr << "[TrackBuddy] Failed to bind port " << config.server.port << std::endl;
      return 1;
    }
  } catch (const std::exception& ex) {
    std::cerr << "[TrackBuddy] Fatal startup error: " << ex.what() << std::endl;
    return 1;
  }

  return 0;
}
