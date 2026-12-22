#include <node_api.h>
#include <valgrind/callgrind.h>
static napi_value on(napi_env e, napi_callback_info i) { CALLGRIND_START_INSTRUMENTATION; CALLGRIND_ZERO_STATS; return NULL; }
static napi_value off(napi_env e, napi_callback_info i) { CALLGRIND_DUMP_STATS; CALLGRIND_STOP_INSTRUMENTATION; return NULL; }
NAPI_MODULE_INIT() {
  napi_value f;
  napi_create_function(env, "on", NAPI_AUTO_LENGTH, on, NULL, &f); napi_set_named_property(env, exports, "on", f);
  napi_create_function(env, "off", NAPI_AUTO_LENGTH, off, NULL, &f); napi_set_named_property(env, exports, "off", f);
  return exports;
}
