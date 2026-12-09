#ifndef TRACKBUDDY_API_ROUTES_HPP
#define TRACKBUDDY_API_ROUTES_HPP

#include <httplib.h>

#include <mutex>

#include "trackbuddy/env_config.hpp"
#include "trackbuddy/storage/mysql_connection.hpp"

namespace trackbuddy {
namespace api {

void register_routes(
    httplib::Server& server,
    storage::MySqlConnection& db_conn,
    std::mutex& db_mutex,
    const AppConfig& config);

}  // namespace api
}  // namespace trackbuddy

#endif  // TRACKBUDDY_API_ROUTES_HPP
