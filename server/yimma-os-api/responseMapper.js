"use strict";

function mapSuccess(data) {
  return {
    ok: true,
    data,
    error: null,
  };
}

function mapError(code, message, details = null) {
  return {
    ok: false,
    data: null,
    error: {
      code,
      message,
      details,
    },
  };
}

module.exports = {
  mapSuccess,
  mapError,
};
