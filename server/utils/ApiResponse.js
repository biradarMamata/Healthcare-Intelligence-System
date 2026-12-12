class ApiResponse {
  constructor(message, data = {}, meta = {}) {
    this.success = true;
    this.message = message;
    this.data = data;
    this.meta = meta;
  }
}

module.exports = ApiResponse;
