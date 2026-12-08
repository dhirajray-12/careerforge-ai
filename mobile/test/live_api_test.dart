import 'package:careerforge_mobile/core/api.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:uuid/uuid.dart';

import 'api_test.dart' show MemoryVault;

void main() {
  const url = String.fromEnvironment('MOBILE_TEST_API');
  test(
    'mobile-created applications and onboarding are visible to a browser session',
    () async {
      final vault = MemoryVault();
      final api = CareerApi(Uri.parse(url), vault);
      final email = 'mobile-smoke-${const Uuid().v4()}@example.test';
      const password = 'mobile-contract-test-password';
      await api.request(
        '/auth/register',
        method: 'POST',
        data: {'name': 'Mobile Contract', 'email': email, 'password': password},
        authenticated: false,
      );
      await api.signIn('/auth/login', {'email': email, 'password': password});
      try {
        await api.request(
          '/users/me/onboarding',
          method: 'PUT',
          data: {
            'name': 'Mobile Contract',
            'desiredRole': 'Engineer',
            'experienceLevel': 'entry',
            'skills': ['Dart'],
          },
        );
        final created = object(
          await api.request(
            '/applications',
            method: 'POST',
            data: {'company': 'Northstar', 'role': 'Engineer'},
          ),
        );
        final resumed = CareerApi(Uri.parse(url), vault);
        expect(await resumed.restore(), isTrue);
        final profile = object(await resumed.request('/users/me'));
        expect(profile['desiredRole'], 'Engineer');
        final list = object(
          await resumed.request('/applications', query: {'page': 1}),
        );
        expect(records(list['items']).single['_id'], created['_id']);
        await resumed.request(
          "/applications/${created['_id']}",
          method: 'PATCH',
          data: {'status': 'applied', 'revision': created['revision']},
        );
        final browser = Dio(BaseOptions(baseUrl: url));
        final login = await browser.post(
          '/auth/login',
          data: {'email': email, 'password': password},
        );
        expect(login.headers['set-cookie'], isNotEmpty);
        expect(object(login.data)['refreshToken'], isNull);
        final updated = object(
          (await browser.get(
            "/applications/${created['_id']}",
            options: Options(
              headers: {
                'Authorization': 'Bearer ${object(login.data)['accessToken']}',
              },
            ),
          )).data,
        );
        expect(updated['status'], 'applied');
      } finally {
        await api.request(
          '/users/me',
          method: 'DELETE',
          data: {'password': password},
        );
      }
    },
    skip: url.isEmpty
        ? 'Set MOBILE_TEST_API to enable the live contract check.'
        : false,
  );
}
