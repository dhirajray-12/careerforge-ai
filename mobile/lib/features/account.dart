import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../core/api.dart';
import '../ui/components.dart';

final apiProvider = Provider(
  (ref) => CareerApi(apiEndpoint(), const SecureTokenVault()),
);
final accountProvider = ChangeNotifierProvider(
  (ref) => Account(ref.watch(apiProvider))..restore(),
);
final themeProvider = StateProvider((ref) => ThemeMode.system);

enum SessionState { loading, offline, signedOut, signedIn }

class Account extends ChangeNotifier {
  Account(this.api) {
    api.onRevoked = () {
      profile = null;
      state = SessionState.signedOut;
      notifyListeners();
    };
  }
  final CareerApi api;
  SessionState state = SessionState.loading;
  Json? profile;
  String? error;

  Future<void> restore() async {
    error = null;
    state = SessionState.loading;
    notifyListeners();
    try {
      if (await api.restore()) {
        await loadProfile();
      } else {
        state = SessionState.signedOut;
      }
    } catch (failure) {
      error = failure is ApiFailure
          ? failure.message
          : 'Your session could not be restored.';
      state = SessionState.offline;
    }
    notifyListeners();
  }

  Future<void> loadProfile() async {
    profile = object(await api.request('/users/me'));
    error = null;
    state = SessionState.signedIn;
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    await api.signIn('/auth/login', {'email': email, 'password': password});
    await _open();
  }

  Future<void> google() async {
    final signIn = GoogleSignIn.instance;
    try {
      await (_googleInitialization ??= signIn.initialize(
        serverClientId: googleServerId,
        clientId: googleIosId.isEmpty ? null : googleIosId,
      ));
      if (!signIn.supportsAuthenticate()) {
        throw const ApiFailure(
          null,
          'Google sign-in is unavailable on this device.',
        );
      }
      final identity = await signIn.authenticate();
      final idToken = identity.authentication.idToken;
      if (idToken == null) {
        throw const ApiFailure(null, 'Google could not verify this account.');
      }
      await api.signIn('/auth/google/mobile', {'idToken': idToken});
      await _open();
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) return;
      throw const ApiFailure(null, 'Google sign-in could not be completed.');
    }
  }

  Future<void>? _googleInitialization;

  Future<void> _open() async {
    try {
      await loadProfile();
    } on ApiFailure catch (failure) {
      if (failure.status == 401) {
        error = failure.message;
        state = SessionState.signedOut;
      } else {
        error = failure.message;
        state = SessionState.offline;
      }
      notifyListeners();
    } catch (_) {
      error =
          'Your profile could not be loaded. Retry to restore your session.';
      state = SessionState.offline;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    error = null;
    try {
      await api.signOut();
    } on ApiFailure catch (failure) {
      error = failure.message;
    } finally {
      profile = null;
      state = SessionState.signedOut;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    api.onRevoked = null;
    super.dispose();
  }
}

class SessionScreen extends ConsumerWidget {
  const SessionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider);
    return Scaffold(
      body: Center(
        child: account.state == SessionState.offline
            ? RetryPanel(
                message: account.error ?? 'The service is unavailable.',
                onRetry: account.restore,
              )
            : const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.auto_awesome, size: 40),
                  SizedBox(height: 20),
                  CircularProgressIndicator(
                    semanticsLabel: 'Restoring your session',
                  ),
                ],
              ),
      ),
    );
  }
}

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key, required this.register});
  final bool register;
  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  bool busy = false;
  String error = '';
  bool registered = false;
  late final Future<bool> googleEnabled = googleServerId.isEmpty
      ? Future.value(false)
      : ref
            .read(apiProvider)
            .request('/auth/options', authenticated: false)
            .then(
              (response) => object(response)['googleMobile'] == true,
              onError: (_) => false,
            );
  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      error = '';
    });
    try {
      await action();
    } catch (failure) {
      if (mounted) {
        setState(
          () => error = failure is ApiFailure
              ? failure.message
              : 'Sign-in could not be completed.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final account = ref.watch(accountProvider);
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 48, 24, 24),
          children: [
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      child: CircleAvatar(
                        radius: 26,
                        backgroundColor: Theme.of(context).colorScheme.primary,
                        foregroundColor: Theme.of(context)
                            .colorScheme
                            .onPrimary,
                        child: const Icon(Icons.auto_awesome),
                      ),
                    ),
                    const SizedBox(height: 28),
                    Text(
                      'CareerForge AI',
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      widget.register
                          ? 'Build your career workspace'
                          : 'Welcome back',
                      style: Theme.of(context).textTheme.displaySmall,
                    ),
                    const SizedBox(height: 24),
                    if (account.error != null && !widget.register)
                      Text(
                        account.error!,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    if (registered) ...[
                      const Text(
                        'Account created. Check your email for the verification link.',
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () => context.go('/login'),
                        child: const Text('Continue to sign in'),
                      ),
                    ] else ...[
                      AutofillGroup(
                        child: InputPanel(
                          fields: [
                            if (widget.register)
                              const InputField('name', 'Name', min: 1, max: 80),
                            const InputField(
                              'email',
                              'Email address',
                              keyboard: TextInputType.emailAddress,
                              min: 3,
                              max: 254,
                            ),
                            const InputField(
                              'password',
                              'Password',
                              secret: true,
                              min: 12,
                              max: 72,
                            ),
                          ],
                          action: widget.register
                              ? 'Create account'
                              : 'Sign in',
                          onSave: (values) => run(() async {
                            if (widget.register) {
                              await account.api.request(
                                '/auth/register',
                                method: 'POST',
                                data: values,
                                authenticated: false,
                              );
                              if (mounted) setState(() => registered = true);
                            } else {
                              await account.login(
                                values['email']!,
                                values['password']!,
                              );
                            }
                          }),
                        ),
                      ),
                      if (busy) const LinearProgressIndicator(),
                      if (error.isNotEmpty) ErrorText(error),
                      if (!widget.register && googleServerId.isNotEmpty)
                        FutureBuilder<bool>(
                          future: googleEnabled,
                          builder: (context, availability) =>
                              availability.data == true
                              ? OutlinedButton(
                                  onPressed: busy
                                      ? null
                                      : () => run(account.google),
                                  child: const Text('Continue with Google'),
                                )
                              : const SizedBox.shrink(),
                        ),
                      TextButton(
                        onPressed: busy
                            ? null
                            : () => context.go(
                                widget.register ? '/login' : '/register',
                              ),
                        child: Text(
                          widget.register
                              ? 'Already have an account? Sign in'
                              : 'Create an account',
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key, this.onboarding = false});
  final bool onboarding;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider);
    final profile = account.profile ?? {};
    return PageBody(
      title: onboarding ? 'Career preferences' : 'Profile',
      children: [
        if (!onboarding) ...[
          ListTile(
            title: Text(label(profile['name'])),
            subtitle: Text(label(profile['email'])),
            leading: const CircleAvatar(child: Icon(Icons.person_outline)),
          ),
          Text(
            profile['emailVerifiedAt'] != null
                ? 'Verified email'
                : 'Email verification pending',
          ),
          if (profile['emailVerifiedAt'] == null &&
              label(profile['email']).isNotEmpty)
            InputPanel(
              fields: const [],
              action: 'Resend verification email',
              success:
                  'If delivery is configured, an email will arrive shortly.',
              onSave: (_) async {
                await account.api.request(
                  '/auth/resend-verification',
                  method: 'POST',
                  data: {'email': profile['email']},
                  authenticated: false,
                );
              },
            ),
        ],
        InputPanel(
          fields: [
            InputField(
              'name',
              'Name',
              value: label(profile['name']),
              min: 1,
              max: 80,
            ),
            InputField(
              'desiredRole',
              'Target role',
              value: label(profile['desiredRole']),
              max: 100,
            ),
            if (onboarding) ...[
              InputField(
                'experienceLevel',
                'Experience level',
                value: label(profile['experienceLevel'], 'entry'),
                options: const {
                  'student': 'Student',
                  'entry': 'Entry level',
                  'mid': 'Mid level',
                  'senior': 'Senior',
                },
              ),
              InputField(
                'skills',
                'Skills, separated by commas',
                value: (profile['skills'] as List? ?? []).join(', '),
              ),
            ],
          ],
          action: onboarding ? 'Save preferences' : 'Save profile',
          success: 'Your profile was saved.',
          onSave: (values) async {
            final payload = <String, dynamic>{
              ...values,
              if (onboarding)
                'skills': values['skills']!
                    .split(',')
                    .map((skill) => skill.trim())
                    .where((skill) => skill.isNotEmpty)
                    .toSet()
                    .toList(),
            };
            await account.api.request(
              onboarding ? '/users/me/onboarding' : '/users/me',
              method: onboarding ? 'PUT' : 'PATCH',
              data: payload,
            );
            await account.loadProfile();
            if (onboarding && context.mounted) context.go('/home');
          },
        ),
      ],
    );
  }
}

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider);
    return PageBody(
      title: 'Settings',
      children: [
        DropdownButtonFormField<ThemeMode>(
          initialValue: ref.watch(themeProvider),
          decoration: const InputDecoration(labelText: 'Appearance'),
          items: [
            for (final mode in ThemeMode.values)
              DropdownMenuItem(
                value: mode,
                child: Text(switch (mode) {
                  ThemeMode.system => 'System',
                  ThemeMode.light => 'Light',
                  ThemeMode.dark => 'Dark',
                }),
              ),
          ],
          onChanged: (mode) {
            if (mode != null) ref.read(themeProvider.notifier).state = mode;
          },
        ),
        ListTile(
          leading: const Icon(Icons.person_outline),
          title: const Text('Edit profile'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/profile'),
        ),
        ListTile(
          leading: const Icon(Icons.tune),
          title: const Text('Career preferences'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/onboarding'),
        ),
        ListTile(
          leading: const Icon(Icons.devices_outlined),
          title: const Text('Active sessions'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/sessions'),
        ),
        OutlinedButton.icon(
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
          onPressed: account.logout,
        ),
      ],
    );
  }
}

class SessionsScreen extends ConsumerWidget {
  const SessionsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<List<Json>>(
      load: () async => records(await api.request('/users/me/sessions')),
      builder: (sessions, refresh) => PageBody(
        title: 'Active sessions',
        refresh: refresh,
        children: [
          for (final session in sessions)
            Card(
              child: ListTile(
                leading: Icon(
                  session['client'] == 'mobile'
                      ? Icons.phone_android
                      : Icons.computer,
                ),
                title: Text(
                  session['current'] == true
                      ? 'This device'
                      : titled(label(session['client'], 'Other device')),
                ),
                subtitle: Text("Expires ${displayDate(session['expiresAt'])}"),
                trailing: session['current'] == true
                    ? null
                    : TextButton(
                        onPressed: () => runAction(context, () async {
                          await api.request(
                            "/users/me/sessions/${session['id']}",
                            method: 'DELETE',
                          );
                          await refresh();
                        }),
                        child: const Text('Sign out'),
                      ),
              ),
            ),
          if (sessions.isEmpty) const Text('There are no active sessions.'),
        ],
      ),
    );
  }
}
