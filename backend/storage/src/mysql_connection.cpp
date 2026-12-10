#include "trackbuddy/storage/mysql_connection.hpp"

#include <cctype>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <stdexcept>

namespace trackbuddy {
namespace storage {

MySqlConnection::MySqlConnection(const DatabaseConfig &config) {
  connect(config);
}

MySqlConnection::~MySqlConnection() { close(); }

MySqlConnection::MySqlConnection(MySqlConnection &&other) noexcept
    : conn_(other.conn_), last_config_(other.last_config_),
      has_config_(other.has_config_), in_transaction_(other.in_transaction_) {
  other.conn_ = nullptr;
  other.has_config_ = false;
  other.in_transaction_ = false;
}

MySqlConnection &MySqlConnection::operator=(MySqlConnection &&other) noexcept {
  if (this != &other) {
    close();
    conn_ = other.conn_;
    last_config_ = other.last_config_;
    has_config_ = other.has_config_;
    in_transaction_ = other.in_transaction_;
    other.conn_ = nullptr;
    other.has_config_ = false;
    other.in_transaction_ = false;
  }
  return *this;
}

void MySqlConnection::connect(const DatabaseConfig &config) {
  last_config_ = config;
  has_config_ = true;
  close();
  conn_ = mysql_init(nullptr);
  if (!conn_) {
    throw std::runtime_error("mysql_init() failed.");
  }

  mysql_options(conn_, MYSQL_SET_CHARSET_NAME, "utf8mb4");

  if (!mysql_real_connect(conn_, config.host.c_str(), config.user.c_str(),
                          config.password.c_str(), config.name.c_str(),
                          config.port, nullptr, 0)) {
    const std::string err = mysql_error(conn_);
    close();
    throw std::runtime_error("MySQL connection failed: " + err);
  }
}

void MySqlConnection::connect_and_migrate(const DatabaseConfig &config,
                                          const std::string &schema_sql_path) {
  for (unsigned char c : config.name) {
    if (!std::isalnum(c) && c != '_') {
      throw std::runtime_error("Invalid DB_NAME characters: " + config.name);
    }
  }

  last_config_ = config;
  has_config_ = true;
  close();
  conn_ = mysql_init(nullptr);
  if (!conn_) {
    throw std::runtime_error("mysql_init() failed.");
  }

  mysql_options(conn_, MYSQL_SET_CHARSET_NAME, "utf8mb4");

  if (!mysql_real_connect(conn_, config.host.c_str(), config.user.c_str(),
                          config.password.c_str(), nullptr, config.port,
                          nullptr, 0)) {
    const std::string err = mysql_error(conn_);
    close();
    throw std::runtime_error("MySQL connection failed: " + err);
  }

  execute("CREATE DATABASE IF NOT EXISTS `" + config.name +
          "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
  if (mysql_select_db(conn_, config.name.c_str()) != 0) {
    const std::string err = mysql_error(conn_);
    close();
    throw std::runtime_error("Failed to select database '" + config.name +
                             "': " + err);
  }

  std::ifstream schema_file(schema_sql_path);
  if (!schema_file.is_open()) {
    throw std::runtime_error("Could not open schema file: " + schema_sql_path);
  }

  std::ostringstream cleaned;
  std::string line;
  while (std::getline(schema_file, line)) {
    std::size_t first = 0;
    while (first < line.size() &&
           std::isspace(static_cast<unsigned char>(line[first]))) {
      ++first;
    }
    if (line.compare(first, 2, "--") == 0) {
      continue;
    }
    cleaned << line << '\n';
  }

  std::stringstream stream(cleaned.str());
  std::string stmt;
  while (std::getline(stream, stmt, ';')) {
    std::size_t start = 0;
    while (start < stmt.size() &&
           std::isspace(static_cast<unsigned char>(stmt[start]))) {
      ++start;
    }
    std::size_t end = stmt.size();
    while (end > start &&
           std::isspace(static_cast<unsigned char>(stmt[end - 1]))) {
      --end;
    }
    if (start >= end)
      continue;
    const std::string sql = stmt.substr(start, end - start);
    if (sql.rfind("CREATE DATABASE", 0) == 0 || sql.rfind("USE ", 0) == 0) {
      continue;
    }
    execute(sql);
  }

  // Idempotent column migrations for existing tables
  auto ensure_column = [this, &config](const std::string &table,
                                       const std::string &column,
                                       const std::string &alter_sql) {
    const std::string col_check =
        "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS "
        "WHERE TABLE_SCHEMA = '" +
        config.name + "' AND TABLE_NAME = '" + table + "' AND COLUMN_NAME = '" +
        column + "'";
    if (mysql_query(conn_, col_check.c_str()) == 0) {
      MYSQL_RES *res = mysql_store_result(conn_);
      MYSQL_ROW row = res ? mysql_fetch_row(res) : nullptr;
      const bool has_col =
          row && row[0] && std::strtol(row[0], nullptr, 10) > 0;
      if (res)
        mysql_free_result(res);
      if (!has_col) {
        execute(alter_sql);
      }
    }
  };

  ensure_column("users", "monthly_budget_cents",
                "ALTER TABLE users ADD COLUMN monthly_budget_cents BIGINT NULL "
                "DEFAULT NULL");
  ensure_column("expense_groups", "budget_cents",
                "ALTER TABLE expense_groups ADD COLUMN budget_cents BIGINT "
                "NULL DEFAULT NULL");
  ensure_column(
      "expense_groups",
      "status",
      "ALTER TABLE expense_groups ADD COLUMN status ENUM('ACTIVE', 'SETTLED') NOT NULL DEFAULT 'ACTIVE'");
  ensure_column(
      "expense_groups",
      "default_split_type",
      "ALTER TABLE expense_groups ADD COLUMN default_split_type ENUM('EQUAL', 'EXACT', 'PERCENT') NOT NULL DEFAULT 'EQUAL'");
  ensure_column(
      "expense_groups",
      "settled_at",
      "ALTER TABLE expense_groups ADD COLUMN settled_at TIMESTAMP NULL DEFAULT NULL");
}

void MySqlConnection::ensure_connected() {
  if (!conn_) {
    if (in_transaction_) {
      throw std::runtime_error("MySQL connection lost during active transaction.");
    }
    if (has_config_) {
      connect(last_config_);
      return;
    }
    throw std::runtime_error("MySQL connection is not initialized.");
  }
  if (mysql_ping(conn_) != 0) {
    if (in_transaction_) {
      throw std::runtime_error("MySQL connection lost during active transaction.");
    }
    if (has_config_) {
      connect(last_config_);
    } else {
      throw std::runtime_error(std::string("MySQL connection lost: ") +
                               mysql_error(conn_));
    }
  }
}

void MySqlConnection::close() noexcept {
  if (conn_) {
    mysql_close(conn_);
    conn_ = nullptr;
  }
  in_transaction_ = false;
}

bool MySqlConnection::is_connected() const noexcept { return conn_ != nullptr; }

void MySqlConnection::execute(const std::string &sql) {
  if (!conn_) {
    throw std::runtime_error("Cannot execute SQL on closed MySQL connection.");
  }
  if (mysql_ping(conn_) != 0) {
    if (in_transaction_) {
      throw std::runtime_error("MySQL connection lost during active transaction.");
    }
    if (has_config_) {
      connect(last_config_);
    } else {
      throw std::runtime_error(std::string("MySQL connection lost: ") +
                               mysql_error(conn_));
    }
  }
  if (mysql_query(conn_, sql.c_str()) != 0) {
    throw std::runtime_error(std::string("MySQL query error: ") +
                             mysql_error(conn_));
  }
}

std::uint64_t MySqlConnection::last_insert_id() const {
  if (!conn_) {
    throw std::runtime_error(
        "Cannot read insert ID from closed MySQL connection.");
  }
  return static_cast<std::uint64_t>(mysql_insert_id(conn_));
}

// -----------------------------------------------------------------------------
// TransactionGuard
// -----------------------------------------------------------------------------
TransactionGuard::TransactionGuard(MySqlConnection &conn) : conn_(conn) {
  conn_.execute("START TRANSACTION");
  conn_.in_transaction_ = true;
  active_ = true;
}

TransactionGuard::~TransactionGuard() {
  if (active_) {
    rollback();
  }
}

void TransactionGuard::commit() {
  if (!active_)
    return;
  conn_.execute("COMMIT");
  conn_.in_transaction_ = false;
  active_ = false;
}

void TransactionGuard::rollback() noexcept {
  if (!active_)
    return;
  try {
    if (conn_.handle() && mysql_ping(conn_.handle()) == 0) {
      conn_.execute("ROLLBACK");
    }
  } catch (...) {
  }
  conn_.in_transaction_ = false;
  active_ = false;
}

// -----------------------------------------------------------------------------
// MySqlStatement
// -----------------------------------------------------------------------------
MySqlStatement::MySqlStatement(MySqlConnection &conn, const std::string &sql) {
  conn.ensure_connected();
  if (!conn.handle()) {
    throw std::runtime_error(
        "Cannot prepare statement on closed MySQL connection.");
  }
  stmt_ = mysql_stmt_init(conn.handle());
  if (!stmt_) {
    throw std::runtime_error("mysql_stmt_init() failed.");
  }
  if (mysql_stmt_prepare(stmt_, sql.c_str(),
                         static_cast<unsigned long>(sql.size())) != 0) {
    const std::string err = mysql_stmt_error(stmt_);
    mysql_stmt_close(stmt_);
    stmt_ = nullptr;
    throw std::runtime_error("mysql_stmt_prepare() failed: " + err);
  }
}

MySqlStatement::~MySqlStatement() {
  if (stmt_) {
    mysql_stmt_close(stmt_);
    stmt_ = nullptr;
  }
}

void MySqlStatement::clear_params() {
  binds_.clear();
  storage_.clear();
}

void MySqlStatement::bind_uint64(std::uint64_t value) {
  auto slot = std::unique_ptr<ParamStorage>(new ParamStorage());
  slot->u64 = value;

  MYSQL_BIND b;
  std::memset(&b, 0, sizeof(b));
  b.buffer_type = MYSQL_TYPE_LONGLONG;
  b.is_unsigned = 1;
  b.buffer = &slot->u64;
  b.is_null = &slot->is_null;

  storage_.push_back(std::move(slot));
  binds_.push_back(b);
}

void MySqlStatement::bind_int64(std::int64_t value) {
  auto slot = std::unique_ptr<ParamStorage>(new ParamStorage());
  slot->i64 = value;

  MYSQL_BIND b;
  std::memset(&b, 0, sizeof(b));
  b.buffer_type = MYSQL_TYPE_LONGLONG;
  b.is_unsigned = 0;
  b.buffer = &slot->i64;
  b.is_null = &slot->is_null;

  storage_.push_back(std::move(slot));
  binds_.push_back(b);
}

void MySqlStatement::bind_uint32(std::uint32_t value) {
  auto slot = std::unique_ptr<ParamStorage>(new ParamStorage());
  slot->u32 = value;

  MYSQL_BIND b;
  std::memset(&b, 0, sizeof(b));
  b.buffer_type = MYSQL_TYPE_LONG;
  b.is_unsigned = 1;
  b.buffer = &slot->u32;
  b.is_null = &slot->is_null;

  storage_.push_back(std::move(slot));
  binds_.push_back(b);
}

void MySqlStatement::bind_string(const std::string &value) {
  auto slot = std::unique_ptr<ParamStorage>(new ParamStorage());
  slot->str = value;
  slot->length = static_cast<unsigned long>(slot->str.size());

  MYSQL_BIND b;
  std::memset(&b, 0, sizeof(b));
  b.buffer_type = MYSQL_TYPE_STRING;
  b.buffer = const_cast<char *>(slot->str.data());
  b.buffer_length = slot->length;
  b.length = &slot->length;
  b.is_null = &slot->is_null;

  storage_.push_back(std::move(slot));
  binds_.push_back(b);
}

void MySqlStatement::bind_null() {
  auto slot = std::unique_ptr<ParamStorage>(new ParamStorage());
  slot->is_null = 1;

  MYSQL_BIND b;
  std::memset(&b, 0, sizeof(b));
  b.buffer_type = MYSQL_TYPE_NULL;
  b.is_null = &slot->is_null;

  storage_.push_back(std::move(slot));
  binds_.push_back(b);
}

void MySqlStatement::execute() {
  if (!binds_.empty()) {
    if (mysql_stmt_bind_param(stmt_, binds_.data()) != 0) {
      throw std::runtime_error(std::string("mysql_stmt_bind_param() failed: ") +
                               mysql_stmt_error(stmt_));
    }
  }
  if (mysql_stmt_execute(stmt_) != 0) {
    throw std::runtime_error(std::string("mysql_stmt_execute() failed: ") +
                             mysql_stmt_error(stmt_));
  }
}

std::uint64_t MySqlStatement::insert_id() const {
  return static_cast<std::uint64_t>(mysql_stmt_insert_id(stmt_));
}

} // namespace storage
} // namespace trackbuddy
