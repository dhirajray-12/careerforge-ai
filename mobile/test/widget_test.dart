import 'package:careerforge_mobile/core/api.dart';
import 'package:careerforge_mobile/features/account.dart';
import 'package:careerforge_mobile/main.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'api_test.dart' show MemoryVault;

void main() {
  testWidgets(
    'signed-out launch opens sign-in and validates missing credentials',
    (tester) async {
      final api = CareerApi(
        Uri.parse('https://careerforge.example.test/api/v1'),
        MemoryVault(),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [apiProvider.overrideWithValue(api)],
          child: const CareerForge(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Welcome back'), findsOneWidget);
      expect(find.text('Create an account'), findsOneWidget);
      await tester.ensureVisible(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      expect(find.text('Enter at least 12 characters'), findsOneWidget);
    },
  );
}
