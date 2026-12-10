#ifndef TRACKBUDDY_STORAGE_MYSQL_CONNECTION_HPP
#define TRACKBUDDY_STORAGE_MYSQL_CONNECTION_HPP

#include <mysql.h>

#include <cstdint>
#include <memory>
#include <string>
#include <type_traits>
#include <vector>

#include "trackbuddy/env_config.hpp"

namespace trackbuddy {
namespace storage {

using MySqlBool = std::remove_pointer<decltype(std::declval<MYSQL_BIND>().is_null)>::type;

/**
 * RAII wrapper for a single MySQL 8.0 connection (`MYSQL*`).
 * Non-copyable; movable.
 */
class MySqlConnection {
 public:
  MySqlConnection() = default;
  explicit MySqlConnection(const DatabaseConfig& config);
  ~MySqlConnection();

  MySqlConnection(const MySqlConnection&) = delete;
  MySqlConnection& operator=(const MySqlConnection&) = delete;

  MySqlConnection(MySqlConnection&& other) noexcept;
  MySqlConnection& operator=(MySqlConnection&& other) noexcept;

  void connect(const DatabaseConfig& config);
  void connect_and_migrate(const DatabaseConfig& config, const std::string& schema_sql_path);
  void ensure_connected();
  void close() noexcept;
  bool is_connected() const noexcept;

  void execute(const std::string& sql);
  std::uint64_t last_insert_id() const;

  MYSQL* handle() const noexcept { return conn_; }

 private:
  friend class TransactionGuard;
  MYSQL* conn_ = nullptr;
  DatabaseConfig last_config_;
  bool has_config_ = false;
  bool in_transaction_ = false;
};

/**
 * Scoped MySQL transaction guard.
 * Automatically rolls back on destruction unless commit() was called.
 */
class TransactionGuard {
 public:
  explicit TransactionGuard(MySqlConnection& conn);
  ~TransactionGuard();

  TransactionGuard(const TransactionGuard&) = delete;
  TransactionGuard& operator=(const TransactionGuard&) = delete;

  void commit();
  void rollback() noexcept;

 private:
  MySqlConnection& conn_;
  bool active_ = false;
};

/**
 * RAII wrapper for MySQL prepared statements (`MYSQL_STMT*`) to prevent SQL injection.
 */
class MySqlStatement {
 public:
  MySqlStatement(MySqlConnection& conn, const std::string& sql);
  ~MySqlStatement();

  MySqlStatement(const MySqlStatement&) = delete;
  MySqlStatement& operator=(const MySqlStatement&) = delete;

  void clear_params();
  void bind_uint64(std::uint64_t value);
  void bind_int64(std::int64_t value);
  void bind_uint32(std::uint32_t value);
  void bind_string(const std::string& value);
  void bind_null();

  void execute();
  std::uint64_t insert_id() const;

  MYSQL_STMT* handle() const noexcept { return stmt_; }

 private:
  struct ParamStorage {
    std::uint64_t u64 = 0;
    std::int64_t i64 = 0;
    std::uint32_t u32 = 0;
    std::string str;
    unsigned long length = 0;
    MySqlBool is_null = 0;
  };

  MYSQL_STMT* stmt_ = nullptr;
  std::vector<MYSQL_BIND> binds_;
  std::vector<std::unique_ptr<ParamStorage>> storage_;
};

}  // namespace storage
}  // namespace trackbuddy

#endif  // TRACKBUDDY_STORAGE_MYSQL_CONNECTION_HPP
