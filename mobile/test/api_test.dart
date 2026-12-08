import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:careerforge_mobile/core/api.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

class MemoryVault implements TokenVault {
  String? value;
  @override
  Future<void> clear() async {
    value = null;
  }

  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String credential) async {
    value = credential;
  }
}

class StubAdapter implements HttpClientAdapter {
  StubAdapter(this.respond);
  final FutureOr<ResponseBody> Function(RequestOptions) respond;
  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => respond(options);
}

ResponseBody jsonReply(int status, Json data) => ResponseBody.fromString(
  jsonEncode(data),
  status,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);

void main() {
  final endpoint = Uri.parse('https://careerforge.example.test/api/v1');

  test(
    'uses native transport and rotates once for concurrent expired requests',
    () async {
      final vault = MemoryVault();
      final dio = Dio();
      var calls = 0;
      final expired = Completer<void>();
      var rejected = 0;
      dio.httpClientAdapter = StubAdapter((options) async {
        expect(options.headers['X-CareerForge-Client'], 'mobile');
        if (options.path == '/auth/login') {
          return jsonReply(200, {
            'accessToken': 'old',
            'refreshToken': 'saved',
          });
        }
        if (options.path == '/auth/refresh') {
          calls++;
          expect(options.data, {'refreshToken': 'saved'});
          await expired.future;
          return jsonReply(200, {
            'accessToken': 'new',
            'refreshToken': 'rotated',
          });
        }
        expect(options.uri.path, '/api/v1/users/me');
        if (options.headers['Authorization'] == 'Bearer old') {
          rejected++;
          if (rejected == 2) expired.complete();
          return jsonReply(401, {});
        }
        expect(options.headers['Authorization'], 'Bearer new');
        return jsonReply(200, {'name': 'Native Tester'});
      });
      final api = CareerApi(endpoint, vault, client: dio);
      await api.signIn('/auth/login', {
        'email': 'native@example.test',
        'password': 'fixture-password',
      });
      final results = await Future.wait([
        api.request('/users/me'),
        api.request('/users/me'),
      ]);
      expect(results, everyElement({'name': 'Native Tester'}));
      expect(calls, 1);
      expect(await vault.read(), 'rotated');
    },
  );

  test('restoring a revoked session clears the stored credential', () async {
    final vault = MemoryVault()..value = 'revoked';
    final dio = Dio()
      ..httpClientAdapter = StubAdapter((_) => jsonReply(401, {}));
    final api = CareerApi(endpoint, vault, client: dio);
    expect(await api.restore(), isFalse);
    expect(await vault.read(), isNull);
  });

  test('restoring offline retains the credential for retry', () async {
    final vault = MemoryVault()..value = 'saved';
    final dio = Dio()
      ..httpClientAdapter = StubAdapter(
        (request) => throw DioException(
          requestOptions: request,
          type: DioExceptionType.connectionError,
        ),
      );
    final api = CareerApi(endpoint, vault, client: dio);
    await expectLater(api.restore(), throwsA(isA<ApiFailure>()));
    expect(await vault.read(), 'saved');
  });

  test(
    'decodes chunked UTF-8, CRLF, comments, and framed SSE events',
    () async {
      final text = utf8.encode(
        ': heartbeat\r\nevent: delta\r\ndata: {"text":"Café"}\r\n\r\nevent: done\ndata: {"answer":"Café"}\n\n',
      );
      final events = await readChatEvents(
        Stream.fromIterable(text.map((byte) => [byte])),
      ).toList();
      expect(events.map((event) => event.type), ['delta', 'done']);
      expect(events.first.data['text'], 'Café');
      expect(events.last.data['answer'], 'Café');
    },
  );
}
