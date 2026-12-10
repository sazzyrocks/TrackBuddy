cmake_minimum_required(VERSION 3.16)
project(TrackBuddyBackend LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

include(FetchContent)

# -----------------------------------------------------------------------------
# Pure C++ Core Financial Engine
# -----------------------------------------------------------------------------
add_library(trackbuddy_core STATIC
  core/src/analytics.cpp
  core/src/balance_engine.cpp
  core/src/debt_simplifier.cpp
  core/src/env_config.cpp
  core/src/splitter.cpp
)

target_include_directories(trackbuddy_core
  PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/core/include
)

if (MSVC)
  target_compile_options(trackbuddy_core PRIVATE /W4 /WX)
else()
  target_compile_options(trackbuddy_core PRIVATE -Wall -Wextra -Werror)
endif()

# -----------------------------------------------------------------------------
# Core Unit Tests
# -----------------------------------------------------------------------------
enable_testing()
add_executable(trackbuddy_core_tests tests/core_tests.cpp)
target_link_libraries(trackbuddy_core_tests PRIVATE trackbuddy_core)
add_test(NAME core_tests COMMAND trackbuddy_core_tests)

# -----------------------------------------------------------------------------
# MySQL 8.0 Storage Layer (enabled automatically when libmysql is available)
# -----------------------------------------------------------------------------
set(MYSQL_ROOT_DIR "C:/Program Files/MySQL/MySQL Server 8.0" CACHE PATH "MySQL installation root")

find_path(MYSQL_INCLUDE_DIR
  NAMES mysql.h
  HINTS
    "${MYSQL_ROOT_DIR}/include"
    "/usr/include/mysql"
    "/usr/include/mariadb"
)

find_library(MYSQL_LIBRARY
  NAMES libmysql mysqlclient mariadb
  HINTS
    "${MYSQL_ROOT_DIR}/lib"
    "/usr/lib/x86_64-linux-gnu"
)

if (MYSQL_INCLUDE_DIR AND MYSQL_LIBRARY)
  message(STATUS "TrackBuddy MySQL storage enabled: ${MYSQL_LIBRARY}")
  add_library(trackbuddy_storage STATIC
    storage/src/mysql_connection.cpp
    storage/src/mysql_repositories.cpp
  )
  target_include_directories(trackbuddy_storage
    PUBLIC
      ${CMAKE_CURRENT_SOURCE_DIR}/storage/include
      ${MYSQL_INCLUDE_DIR}
  )
  target_link_libraries(trackbuddy_storage
    PUBLIC
      trackbuddy_core
      ${MYSQL_LIBRARY}
  )
else()
  message(STATUS "MySQL client library not found for target arch; skipping trackbuddy_storage.")
endif()

# -----------------------------------------------------------------------------
# C++ HTTP REST Server (trackbuddy_server)
# -----------------------------------------------------------------------------
option(BUILD_API_SERVER "Build the HTTP REST API server" ON)

if (BUILD_API_SERVER AND TARGET trackbuddy_storage)
  find_package(OpenSSL REQUIRED)

  FetchContent_Declare(
    nlohmann_json
    URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.hpp
    DOWNLOAD_NO_EXTRACT TRUE
  )
  FetchContent_GetProperties(nlohmann_json)
  if (NOT nlohmann_json_POPULATED)
    FetchContent_Populate(nlohmann_json)
  endif()
  file(MAKE_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/_deps/json_include/nlohmann")
  file(COPY_FILE "${nlohmann_json_SOURCE_DIR}/json.hpp"
    "${CMAKE_CURRENT_BINARY_DIR}/_deps/json_include/nlohmann/json.hpp")

  FetchContent_Declare(
    cpp_httplib
    URL https://raw.githubusercontent.com/yhirose/cpp-httplib/v0.18.3/httplib.h
    DOWNLOAD_NO_EXTRACT TRUE
  )
  FetchContent_GetProperties(cpp_httplib)
  if (NOT cpp_httplib_POPULATED)
    FetchContent_Populate(cpp_httplib)
  endif()

  add_executable(trackbuddy_server
    api/src/auth_service.cpp
    api/src/routes.cpp
    api/src/main.cpp
  )

  target_include_directories(trackbuddy_server
    PRIVATE
      ${CMAKE_CURRENT_SOURCE_DIR}/api/include
      ${CMAKE_CURRENT_BINARY_DIR}/_deps/json_include
      ${cpp_httplib_SOURCE_DIR}
  )

  target_link_libraries(trackbuddy_server
    PRIVATE
      trackbuddy_storage
      trackbuddy_core
      OpenSSL::Crypto
  )

  if (WIN32)
    target_compile_definitions(trackbuddy_server PRIVATE
      _WIN32_WINNT=0x0A00
      WIN32_LEAN_AND_MEAN
      NOMINMAX
    )
    target_link_libraries(trackbuddy_server PRIVATE ws2_32 crypt32)
    # Copy libmysql.dll next to trackbuddy_server.exe if present
    if (EXISTS "${MYSQL_ROOT_DIR}/lib/libmysql.dll")
      add_custom_command(TARGET trackbuddy_server POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_if_different
          "${MYSQL_ROOT_DIR}/lib/libmysql.dll"
          "$<TARGET_FILE_DIR:trackbuddy_server>"
      )
    endif()
  endif()
endif()
