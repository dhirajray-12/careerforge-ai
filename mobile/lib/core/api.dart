import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef Json = Map<String, dynamic>;

Json object(Object? value) => Map<String, dynamic>.from(value as Map);
List<Json> records(Object? value) =>
    value is List ? value.map(object).toList() : const [];
String label(Object? value, [String fallback = '']) =>
    value is String && value.isNotEmpty ? value : fallback;

const googleServerId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');
const googleIosId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');

Uri apiEndpoint() {
  const configured = String.fromEnvironment('API_BASE_URL');
  const env = String.fromEnvironment('APP_ENV', defaultValue: 'development');
  final value = configured.isNotEmpty
      ? configured
      : Platform.isAndroid
      ? 'http://10.0.2.2:5000/api/v1'
      : 'http://127.0.0.1:5000/api/v1';
  final uri = Uri.parse(value);
  final requireTls = kReleaseMode || env == 'production';
  if (!uri.hasAuthority ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      uri.hasQuery ||
      uri.hasFragment ||
      uri.path != '/api/v1' ||
      (uri.scheme != 'https' && (requireTls || uri.scheme != 'http'))) {
    throw const FormatException(
      'Configure a valid API_BASE_URL ending in /api/v1. Release builds require HTTPS.',
    );
  }
  return uri;
}

abstract interface class TokenVault {
  Future<String?> read();
  Future<void> write(String value);
  Future<void> clear();
}

class SecureTokenVault implements TokenVault {
  const SecureTokenVault();
  static const _key = 'careerforge.refresh';
  static const _storage = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );
  @override
  Future<String?> read() => _storage.read(key: _key);
  @override
  Future<void> write(String value) => _storage.write(key: _key, value: value);
  @override
  Future<void> clear() => _storage.delete(key: _key);
}

class ApiFailure implements Exception {
  const ApiFailure(this.status, this.message);
  final int? status;
  final String message;
  @override
  String toString() => message;

  factory ApiFailure.fromDio(DioException error) {
    final status = error.response?.statusCode;
    final body = error.response?.data;
    return ApiFailure(status, switch (status) {
      400 =>
        body is Map
            ? label(body['message'], 'Check your entries and try again.')
            : 'Check your entries and try again.',
      401 => 'Your sign-in could not be verified.',
      403 => 'This action is unavailable for your account.',
      404 => 'This item is unavailable.',
      409 =>
        body is Map
            ? label(
                body['message'],
                'The record changed. Refresh and try again.',
              )
            : 'The record changed. Refresh and try again.',
      413 => 'This file exceeds the upload limit.',
      429 => 'Too many requests. Wait a minute and try again.',
      null =>
        'The server could not be reached. Check your connection and retry.',
      _ => 'The service is temporarily unavailable.',
    });
  }
}

class CareerApi {
  CareerApi(Uri endpoint, this.vault, {Dio? client}) : _dio = client ?? Dio() {
    _dio.options
      ..baseUrl = endpoint.toString()
      ..connectTimeout = const Duration(seconds: 12)
      ..receiveTimeout = const Duration(seconds: 90)
      ..sendTimeout = const Duration(seconds: 40)
      ..followRedirects = false
      ..headers = {
        'X-CareerForge-Client': 'mobile',
        'Accept': 'application/json',
      };
  }
  final Dio _dio;
  final TokenVault vault;
  String? _access;
  String? _credential;
  Future<String>? _rotation;
  VoidCallback? onRevoked;

  Future<bool> restore() async {
    _credential = await vault.read();
    if (_credential == null) return false;
    try {
      await _refresh();
      return true;
    } on ApiFailure catch (error) {
      if (error.status == 401) return false;
      rethrow;
    }
  }

  Future<void> signIn(String endpoint, Json payload) async {
    final result = object(
      await request(
        endpoint,
        method: 'POST',
        data: payload,
        authenticated: false,
      ),
    );
    await _storeTokens(result);
  }

  Future<void> _storeTokens(Json result) async {
    final access = label(result['accessToken']);
    final refresh = label(result['refreshToken']);
    if (access.isEmpty || refresh.isEmpty) {
      throw const ApiFailure(
        null,
        'The server returned an incomplete session.',
      );
    }
    await vault.write(refresh);
    _access = access;
    _credential = refresh;
  }

  Future<String> _refresh() {
    return _rotation ??= _rotate().whenComplete(() => _rotation = null);
  }

  Future<String> _rotate() async {
    final refresh = _credential;
    if (refresh == null) throw const ApiFailure(401, 'Sign in to continue.');
    try {
      final result = object(
        await request(
          '/auth/refresh',
          method: 'POST',
          data: {'refreshToken': refresh},
          authenticated: false,
        ),
      );
      await _storeTokens(result);
      return _access!;
    } on ApiFailure catch (error) {
      if (error.status == 401) {
        _access = null;
        _credential = null;
        await vault.clear();
        onRevoked?.call();
      }
      rethrow;
    }
  }

  Future<void> signOut() async {
    try {
      await _rotation;
    } on ApiFailure {
      // The current credential may have been revoked while signing out.
    }
    final refresh = _credential;
    _access = null;
    _credential = null;
    await vault.clear();
    if (refresh != null) {
      try {
        await request(
          '/auth/logout',
          method: 'POST',
          data: {'refreshToken': refresh},
          authenticated: false,
        );
      } on ApiFailure {
        throw const ApiFailure(
          null,
          'Signed out on this device. The server could not confirm revocation.',
        );
      }
    }
  }

  Future<dynamic> request(
    String path, {
    String method = 'GET',
    Object? data,
    Json? query,
    bool authenticated = true,
    ResponseType type = ResponseType.json,
    CancelToken? cancelToken,
  }) async {
    Future<dynamic> send(String? token) async {
      final body = data is FormData ? data.clone() : data;
      return (await _dio.request<dynamic>(
        path,
        data: body,
        queryParameters: query,
        cancelToken: cancelToken,
        options: Options(
          method: method,
          responseType: type,
          receiveDataWhenStatusError: type != ResponseType.stream,
          headers: {
            if (token != null) 'Authorization': 'Bearer $token',
            if (type == ResponseType.stream) 'Accept': 'text/event-stream',
          },
        ),
      )).data;
    }

    final sent = authenticated ? _access ?? await _refresh() : null;
    try {
      return await send(sent);
    } on DioException catch (error) {
      if (!authenticated || error.response?.statusCode != 401) {
        throw ApiFailure.fromDio(error);
      }
      final renewed = _access != null && _access != sent
          ? _access!
          : await _refresh();
      try {
        return await send(renewed);
      } on DioException catch (retryError) {
        throw ApiFailure.fromDio(retryError);
      }
    }
  }

  Stream<ChatEvent> chat(String id, Json input, CancelToken cancel) async* {
    final body = await request(
      '/chat/conversations/$id/messages',
      method: 'POST',
      data: input,
      type: ResponseType.stream,
      cancelToken: cancel,
    ) as ResponseBody;
    yield* readChatEvents(body.stream);
  }
}

class ChatEvent {
  const ChatEvent(this.type, this.data);
  final String type;
  final Json data;
}

Stream<ChatEvent> readChatEvents(Stream<List<int>> bytes) async* {
  var event = 'message';
  final buffer = <String>[];
  await for (final line
      in bytes.transform(utf8.decoder).transform(const LineSplitter())) {
    if (line.isEmpty) {
      if (buffer.isNotEmpty) {
        yield ChatEvent(event, object(jsonDecode(buffer.join('\n'))));
      }
      buffer.clear();
      event = 'message';
    } else if (line.startsWith('event:')) {
      event = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      buffer.add(line.substring(5).trimLeft());
    }
  }
}
