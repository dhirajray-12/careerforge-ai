import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/api.dart';
import 'features/account.dart';
import 'features/career.dart';
import 'features/knowledge.dart';
import 'features/planner.dart';
import 'ui/components.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    apiEndpoint();
    runApp(const ProviderScope(child: CareerForge()));
  } on FormatException catch (error) {
    runApp(
      MaterialApp(
        home: Scaffold(
          body: SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(error.message),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

final routerProvider = Provider((ref) {
  final account = ref.read(accountProvider);
  final router = GoRouter(
    initialLocation: '/home',
    refreshListenable: account,
    redirect: (_, route) {
      final path = route.matchedLocation;
      final authPage = path == '/login' || path == '/register';
      final landing = (account.profile ?? const {})['onboardedAt'] == null
          ? '/onboarding'
          : '/home';
      return switch (account.state) {
        SessionState.loading ||
        SessionState.offline => path == '/session' ? null : '/session',
        SessionState.signedOut => authPage ? null : '/login',
        SessionState.signedIn =>
          authPage || path == '/session' ? landing : null,
      };
    },
    routes: [
      GoRoute(path: '/session', builder: (_, _) => const SessionScreen()),
      GoRoute(
        path: '/login',
        builder: (_, _) => const SignInScreen(register: false),
      ),
      GoRoute(
        path: '/register',
        builder: (_, _) => const SignInScreen(register: true),
      ),
      ShellRoute(
        builder: (context, state, child) =>
            Workspace(path: state.uri.path, child: child),
        routes: [
          GoRoute(path: '/home', builder: (_, _) => const HomeScreen()),
          GoRoute(
            path: '/prepare',
            builder: (_, _) => const DirectoryScreen(preparation: true),
          ),
          GoRoute(
            path: '/track',
            builder: (_, _) => const DirectoryScreen(preparation: false),
          ),
          GoRoute(path: '/resumes', builder: (_, _) => const ResumesScreen()),
          GoRoute(path: '/matching', builder: (_, _) => const MatchScreen()),
          GoRoute(
            path: '/interviews',
            builder: (_, _) => const InterviewsScreen(),
          ),
          GoRoute(
            path: '/knowledge',
            builder: (_, _) => const KnowledgeScreen(),
          ),
          GoRoute(
            path: '/applications',
            builder: (_, _) => const ApplicationsScreen(),
          ),
          GoRoute(path: '/learning', builder: (_, _) => const LearningScreen()),
          GoRoute(
            path: '/communications',
            builder: (_, _) => const CommunicationsScreen(),
          ),
          GoRoute(
            path: '/notifications',
            builder: (_, _) => const NotificationsScreen(),
          ),
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(
            path: '/onboarding',
            builder: (_, _) => const ProfileScreen(onboarding: true),
          ),
          GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
          GoRoute(path: '/sessions', builder: (_, _) => const SessionsScreen()),
        ],
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});

class CareerForge extends ConsumerWidget {
  const CareerForge({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => MaterialApp.router(
    title: 'CareerForge AI',
    debugShowCheckedModeBanner: false,
    routerConfig: ref.watch(routerProvider),
    theme: careerTheme(Brightness.light),
    darkTheme: careerTheme(Brightness.dark),
    themeMode: ref.watch(themeProvider),
  );
}

ThemeData careerTheme(Brightness brightness) {
  final scheme = ColorScheme.fromSeed(
    seedColor: const Color(0xff245844),
    brightness: brightness,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: brightness == Brightness.light
        ? const Color(0xfffaf8f2)
        : scheme.surface,
    inputDecorationTheme: const InputDecorationTheme(
      border: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(12)),
      ),
    ),
    cardTheme: const CardThemeData(elevation: 0, margin: EdgeInsets.zero),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(0, 48)),
    ),
  );
}

class Workspace extends StatelessWidget {
  const Workspace({super.key, required this.path, required this.child});
  final String path;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final current = switch (path) {
      '/prepare' ||
      '/resumes' ||
      '/matching' ||
      '/interviews' ||
      '/knowledge' => 1,
      '/track' ||
      '/applications' ||
      '/learning' ||
      '/communications' ||
      '/notifications' => 2,
      '/settings' || '/profile' || '/onboarding' || '/sessions' => 3,
      _ => 0,
    };
    return Scaffold(
      appBar: AppBar(
        title: const Text('CareerForge AI'),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => context.go('/notifications'),
            icon: const Icon(Icons.notifications_outlined),
          ),
        ],
      ),
      body: SafeArea(top: false, child: child),
      bottomNavigationBar: NavigationBar(
        selectedIndex: current,
        onDestinationSelected: (index) =>
            context.go(['/home', '/prepare', '/track', '/settings'][index]),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(
            icon: Icon(Icons.auto_awesome_outlined),
            label: 'Prepare',
          ),
          NavigationDestination(
            icon: Icon(Icons.work_outline),
            label: 'Career Desk',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            label: 'Account',
          ),
        ],
      ),
    );
  }
}

class DirectoryScreen extends StatelessWidget {
  const DirectoryScreen({super.key, required this.preparation});
  final bool preparation;
  @override
  Widget build(BuildContext context) => PageBody(
    title: preparation ? 'Prepare' : 'Career Desk',
    children: [
      for (final (path, title, description, icon)
          in preparation ? preparationLinks : plannerLinks)
        Card(
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              vertical: 8,
              horizontal: 16,
            ),
            leading: Icon(icon),
            title: Text(title),
            subtitle: Text(description),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push(path),
          ),
        ),
    ],
  );
}

const preparationLinks = [
  (
    '/resumes',
    'Resume Studio',
    'Upload a resume and review its analysis.',
    Icons.description_outlined,
  ),
  (
    '/matching',
    'Job Match',
    'Compare your experience with a job description.',
    Icons.compare_arrows_outlined,
  ),
  (
    '/interviews',
    'Interview Lab',
    'Practice a role-specific interview and review feedback.',
    Icons.mic_none_outlined,
  ),
  (
    '/knowledge',
    'Knowledge Lab',
    'Ask questions about your saved documents.',
    Icons.forum_outlined,
  ),
];
const plannerLinks = [
  (
    '/applications',
    'Applications',
    'Track roles, stages and follow-ups.',
    Icons.work_outline,
  ),
  (
    '/learning',
    'Learning',
    'Plan your practice and track milestones.',
    Icons.route_outlined,
  ),
  (
    '/communications',
    'Communications',
    'Generate and edit outreach drafts.',
    Icons.mail_outline,
  ),
  (
    '/notifications',
    'Notifications',
    'Review due dates and reminders.',
    Icons.notifications_outlined,
  ),
];

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    final name = label(ref.watch(accountProvider).profile?['name'], 'there');
    return Remote<List<Json>>(
      load: () => Future.wait(
        [
          '/career/dashboard',
          '/planner/dashboard',
        ].map((path) async => object(await api.request(path))),
      ),
      builder: (data, refresh) {
        final career = data[0];
        final planner = data[1];
        return PageBody(
          title: 'Welcome, $name',
          refresh: refresh,
          children: [
            Card(
              color: Theme.of(context).colorScheme.primaryContainer,
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Your workspace',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      career['mode'] == 'ai'
                          ? 'AI feedback enabled'
                          : 'Practice mode',
                    ),
                    const SizedBox(height: 16),
                    Wrap(
                      spacing: 12,
                      runSpacing: 8,
                      children: [
                        Chip(label: Text('${career['resumes'] ?? 0} resumes')),
                        Chip(
                          label: Text('${career['matches'] ?? 0} job matches'),
                        ),
                        Chip(
                          label: Text(
                            '${career['interviews'] ?? 0} completed interviews',
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            Card(
              child: ListTile(
                leading: const Icon(Icons.work_outline),
                title: const Text('Applications'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/applications'),
              ),
            ),
            Card(
              child: ListTile(
                leading: const Icon(Icons.notifications_outlined),
                title: const Text('Reminders'),
                subtitle: Text('${planner['unread'] ?? 0} unread'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/notifications'),
              ),
            ),
            FilledButton.icon(
              onPressed: () => context.go('/prepare'),
              icon: const Icon(Icons.arrow_forward),
              label: const Text('Open preparation tools'),
            ),
          ],
        );
      },
    );
  }
}
