import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../ui/components.dart';
import 'account.dart';

const stages = {
  'saved': 'Saved',
  'applied': 'Applied',
  'assessment': 'Assessment',
  'interview-scheduled': 'Interview scheduled',
  'interview-completed': 'Interview completed',
  'offer': 'Offer',
  'rejected': 'Rejected',
  'withdrawn': 'Withdrawn',
};

class ApplicationsScreen extends ConsumerStatefulWidget {
  const ApplicationsScreen({super.key});
  @override
  ConsumerState<ApplicationsScreen> createState() => _ApplicationsState();
}

class _ApplicationsState extends ConsumerState<ApplicationsScreen> {
  var page = 1;
  var search = '';
  var stage = '';
  final searchText = TextEditingController();

  @override
  void dispose() {
    searchText.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final api = ref.watch(apiProvider);
    return Remote<Json>(
      key: ValueKey((page, search, stage)),
      load: () async => object(
        await api.request(
          '/applications',
          query: {
            'page': page,
            'q': search,
            if (stage.isNotEmpty) 'status': stage,
          },
        ),
      ),
      builder: (data, refresh) {
        final applications = records(data['items']);
        return PageBody(
          title: 'Applications',
          refresh: refresh,
          children: [
            FilledButton.icon(
              onPressed: () => edit(api, refresh),
              icon: const Icon(Icons.add),
              label: const Text('New application'),
            ),
            TextField(
              controller: searchText,
              maxLength: 120,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                labelText: 'Search applications',
                suffixIcon: IconButton(
                  tooltip: 'Search',
                  icon: const Icon(Icons.search),
                  onPressed: applySearch,
                ),
              ),
              onSubmitted: (_) => applySearch(),
            ),
            DropdownButtonFormField<String>(
              initialValue: stage,
              decoration: const InputDecoration(labelText: 'Stage'),
              items: [
                for (final item in const {'': 'All stages', ...stages}.entries)
                  DropdownMenuItem(value: item.key, child: Text(item.value)),
              ],
              onChanged: (value) => setState(() {
                stage = value ?? '';
                page = 1;
              }),
            ),
            if (applications.isEmpty)
              const Text('No applications match this view.'),
            for (final application in applications)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.work_outline),
                  title: Text(label(application['role'])),
                  subtitle: Text(
                    [
                      label(application['company']),
                      stages[application['status']] ?? '',
                      if (application['followUpOn'] != null)
                        "Follow up ${displayDate(application['followUpOn'])}",
                    ].join(' · '),
                  ),
                  trailing: const Icon(Icons.edit_outlined),
                  onTap: () => edit(api, refresh, application),
                ),
              ),
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              children: [
                if (page > 1)
                  TextButton(
                    onPressed: () => setState(() => page--),
                    child: const Text('Previous'),
                  ),
                if (page * (data['pageSize'] as int) < (data['total'] as int))
                  TextButton(
                    onPressed: () => setState(() => page++),
                    child: const Text('Next page'),
                  ),
              ],
            ),
          ],
        );
      },
    );
  }

  void applySearch() => setState(() {
    search = searchText.text.trim();
    page = 1;
  });

  Future<void> edit(
    CareerApi api,
    Future<void> Function() refresh, [
    Json? value,
  ]) {
    final application = value ?? {};
    final id = application['_id'];
    return editSheet(
      context,
      id == null ? 'New application' : 'Edit application',
      [
        InputField(
          'company',
          'Company',
          value: label(application['company']),
          min: 1,
          max: 100,
        ),
        InputField(
          'role',
          'Job title',
          value: label(application['role']),
          min: 1,
          max: 120,
        ),
        InputField(
          'status',
          'Stage',
          options: stages,
          value: label(application['status'], 'saved'),
        ),
        InputField(
          'jobUrl',
          'Job link',
          value: label(application['jobUrl']),
          max: 500,
          keyboard: TextInputType.url,
        ),
        InputField(
          'followUpOn',
          'Follow-up date (YYYY-MM-DD)',
          value: displayDate(application['followUpOn']),
          max: 10,
        ),
        InputField(
          'interviewOn',
          'Interview date (YYYY-MM-DD)',
          value: displayDate(application['interviewOn']),
          max: 10,
        ),
        InputField(
          'notes',
          'Notes',
          value: label(application['notes']),
          max: 4500,
          lines: 3,
        ),
      ],
      'Save application',
      (values) async {
        await api.request(
          id == null ? '/applications' : '/applications/$id',
          method: id == null ? 'POST' : 'PATCH',
          data: {
            ...values,
            for (final key in ['followUpOn', 'interviewOn'])
              if (values[key]!.isEmpty) key: null,
            if (id != null) 'revision': application['revision'],
          },
        );
        await refresh();
      },
    );
  }
}

class LearningScreen extends ConsumerWidget {
  const LearningScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<List<Json>>(
      load: () async => records(await api.request('/roadmaps')),
      builder: (plans, refresh) => PageBody(
        title: 'Learning',
        refresh: refresh,
        children: [
          OutlinedButton.icon(
            icon: const Icon(Icons.add),
            label: const Text('New learning plan'),
            onPressed: () => editSheet(
              context,
              'New learning plan',
              [
                InputField(
                  'role',
                  'Target role',
                  value: label(
                    ref.read(accountProvider).profile?['desiredRole'],
                  ),
                  min: 1,
                  max: 120,
                ),
                InputField(
                  'weeklyHours',
                  'Hours per week',
                  value: '5',
                  options: {for (var i = 1; i <= 30; i++) '$i': '$i'},
                ),
                const InputField('goal', 'Learning goal', max: 340, lines: 2),
                const InputField(
                  'description',
                  'Job description (optional)',
                  max: 5000,
                  lines: 4,
                ),
              ],
              'Create learning plan',
              (values) async {
                await api.request(
                  '/roadmaps/generate',
                  method: 'POST',
                  data: {
                    ...values,
                    'weeklyHours': int.parse(values['weeklyHours']!),
                  },
                );
                await refresh();
              },
            ),
          ),
          if (plans.isEmpty)
            const Text(
              'Create a plan to set a weekly practice budget and track your progress.',
            ),
          for (final plan in plans)
            Card(
              child: ExpansionTile(
                key: ValueKey(plan['_id']),
                title: Text(label(plan['role'])),
                subtitle: Text("${plan['weeklyHours']} hours per week"),
                children: [
                  if (label(plan['goal']).isNotEmpty)
                    ListTile(title: Text(label(plan['goal']))),
                  for (final step in records(plan['steps']))
                    CheckboxListTile(
                      value: step['completedAt'] != null,
                      title: Text(label(step['title'])),
                      subtitle: Text(
                        "Week ${step['week']} · ${step['hours']} h\n${label(step['exercise'])}\nDeliverable: ${label(step['deliverable'])}",
                      ),
                      onChanged: (value) => runAction(context, () async {
                        await api.request(
                          "/roadmaps/${plan['_id']}/progress",
                          method: 'PATCH',
                          data: {
                            'stepId': step['id'],
                            'completed': value ?? false,
                          },
                        );
                        await refresh();
                      }),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

const outreachTypes = {
  'cover-letter': 'Cover letter',
  'application-email': 'Application email',
  'recruiter-message': 'Recruiter message',
  'connection-request': 'Connection request',
  'referral-request': 'Referral request',
  'whatsapp': 'WhatsApp message',
  'interview-follow-up': 'Interview follow-up',
  'thank-you': 'Thank-you note',
  'salary-negotiation': 'Salary negotiation',
  'offer-acceptance': 'Offer acceptance',
  'offer-rejection': 'Offer rejection',
  'introduction': 'Introduction',
};

class CommunicationsScreen extends ConsumerWidget {
  const CommunicationsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<List<Json>>(
      load: () async => records(await api.request('/communications/history')),
      builder: (drafts, refresh) => PageBody(
        title: 'Communications',
        refresh: refresh,
        children: [
          FilledButton.icon(
            icon: const Icon(Icons.edit_note),
            label: const Text('New draft'),
            onPressed: () => editSheet(
              context,
              'New message draft',
              const [
                InputField('kind', 'Message type', options: outreachTypes),
                InputField(
                  'tone',
                  'Tone',
                  options: {
                    'professional': 'Professional',
                    'formal': 'Formal',
                    'friendly': 'Friendly',
                    'concise': 'Concise',
                    'confident': 'Confident',
                  },
                ),
                InputField('company', 'Company', max: 100),
                InputField('role', 'Role', max: 120),
                InputField('recipient', 'Recipient', max: 100),
                InputField('details', 'Facts to include', max: 3500, lines: 4),
              ],
              'Generate draft',
              (values) async {
                await api.request(
                  '/communications/generate',
                  method: 'POST',
                  data: values,
                );
                await refresh();
              },
            ),
          ),
          if (drafts.isEmpty)
            const Text('Drafted messages will appear here for your review.'),
          for (final draft in drafts)
            Card(
              child: ExpansionTile(
                key: ValueKey(draft['_id']),
                leading: Icon(
                  draft['favorite'] == true ? Icons.star : Icons.mail_outline,
                ),
                title: Text(
                  label(
                    draft['subject'],
                    outreachTypes[draft['kind']] ?? 'Draft',
                  ),
                ),
                subtitle: Text(titled(label(draft['source']))),
                childrenPadding: const EdgeInsets.all(16),
                children: [
                  SelectableText(label(draft['body'])),
                  Wrap(
                    children: [
                      TextButton.icon(
                        icon: const Icon(Icons.edit_outlined),
                        label: const Text('Edit'),
                        onPressed: () => editSheet(
                          context,
                          'Edit draft',
                          [
                            InputField(
                              'subject',
                              'Subject',
                              value: label(draft['subject']),
                              max: 150,
                            ),
                            InputField(
                              'body',
                              'Message',
                              value: label(draft['body']),
                              min: 1,
                              max: 4500,
                              lines: 8,
                            ),
                          ],
                          'Save edits',
                          (values) async {
                            await api.request(
                              "/communications/${draft['_id']}",
                              method: 'PATCH',
                              data: values,
                            );
                            await refresh();
                          },
                        ),
                      ),
                      TextButton.icon(
                        icon: const Icon(Icons.copy_outlined),
                        label: const Text('Copy'),
                        onPressed: () => runAction(context, () async {
                          await Clipboard.setData(
                            ClipboardData(
                              text: [
                                label(draft['subject']),
                                label(draft['body']),
                              ].where((part) => part.isNotEmpty).join('\n\n'),
                            ),
                          );
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Draft copied.')),
                            );
                          }
                        }),
                      ),
                      TextButton.icon(
                        icon: const Icon(Icons.star_border),
                        label: Text(
                          draft['favorite'] == true ? 'Unfavorite' : 'Favorite',
                        ),
                        onPressed: () => runAction(context, () async {
                          await api.request(
                            "/communications/${draft['_id']}",
                            method: 'PATCH',
                            data: {'favorite': draft['favorite'] != true},
                          );
                          await refresh();
                        }),
                      ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<(List<Json>, Json)>(
      interval: const Duration(seconds: 30),
      load: () async => (
        records(await api.request('/notifications')),
        object(await api.request('/notifications/preferences')),
      ),
      builder: (data, refresh) {
        final (notices, preferences) = data;
        return PageBody(
          title: 'Notifications',
          refresh: refresh,
          children: [
            SwitchListTile(
              title: const Text('Email reminders'),
              subtitle: Text(
                preferences['verified'] != true
                    ? 'Verify your email to opt in.'
                    : preferences['emailAvailable'] != true
                    ? 'Email delivery is unavailable on this server.'
                    : 'Send due reminders to your verified email.',
              ),
              value: preferences['email'] == true,
              onChanged:
                  preferences['email'] != true &&
                      (preferences['verified'] != true ||
                          preferences['emailAvailable'] != true)
                  ? null
                  : (enabled) => runAction(context, () async {
                      await api.request(
                        '/notifications/preferences',
                        method: 'PATCH',
                        data: {'email': enabled},
                      );
                      await refresh();
                    }),
            ),
            if (notices.isEmpty)
              const Text(
                'No reminders due. Set a follow-up or interview date in Applications.',
              ),
            if (notices.any((item) => item['readAt'] == null))
              OutlinedButton(
                onPressed: () => runAction(context, () async {
                  await api.request('/notifications/read-all', method: 'PATCH');
                  await refresh();
                }),
                child: const Text('Mark all read'),
              ),
            for (final notice in notices)
              Card(
                child: ListTile(
                  leading: Icon(
                    notice['readAt'] == null
                        ? Icons.notifications_active_outlined
                        : Icons.notifications_none,
                  ),
                  title: Text(label(notice['title'])),
                  subtitle: Text(
                    "${displayDate(notice['dueOn'])} (UTC) · ${notice['readAt'] == null ? 'Unread' : 'Read'}",
                  ),
                  onTap: notice['readAt'] != null
                      ? null
                      : () => runAction(context, () async {
                          await api.request(
                            "/notifications/${notice['_id']}/read",
                            method: 'PATCH',
                          );
                          await refresh();
                        }),
                ),
              ),
          ],
        );
      },
    );
  }
}
