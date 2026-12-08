import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../ui/components.dart';
import 'account.dart';

Future<void> pickUpload(
  CareerApi api,
  String path,
  List<String> extensions,
) async {
  final selection = await FilePicker.platform.pickFiles(
    type: FileType.custom,
    allowedExtensions: extensions,
  );
  final file = selection?.files.single;
  if (file == null) return;
  if (file.size > 4 * 1024 * 1024) {
    throw const ApiFailure(413, 'Choose a file no larger than 4 MB.');
  }
  final localPath = file.path;
  if (localPath == null) {
    throw const ApiFailure(null, 'The selected file could not be opened.');
  }
  await api.request(
    path,
    method: 'POST',
    data: FormData.fromMap({
      'file': await MultipartFile.fromFile(localPath, filename: file.name),
    }),
  );
}

void showDetail(BuildContext context, Widget body) {
  Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (_) => Scaffold(
        appBar: AppBar(title: const Text('CareerForge AI')),
        body: SafeArea(top: false, child: body),
      ),
    ),
  );
}

Map<String, String> readyResumes(Object? response) => {
  for (final resume in records(response))
    if (resume['status'] == 'ready')
      label(resume['_id']): "${resume['filename']} · v${resume['revision']}",
};

class ResumesScreen extends ConsumerWidget {
  const ResumesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<List<Json>>(
      interval: const Duration(seconds: 15),
      load: () async => records(await api.request('/resumes')),
      builder: (resumes, refresh) => PageBody(
        title: 'Resume Studio',
        refresh: refresh,
        children: [
          FilledButton.icon(
            icon: const Icon(Icons.upload_file),
            label: const Text('Upload PDF or DOCX'),
            onPressed: () => runAction(context, () async {
              await pickUpload(api, '/resumes/upload', ['pdf', 'docx']);
              await refresh();
            }),
          ),
          if (resumes.isEmpty)
            const Text(
              'Upload a resume to get an estimated ATS score and practical suggestions.',
            ),
          for (final resume in resumes)
            Card(
              child: ListTile(
                title: Text(label(resume['filename'])),
                subtitle: Text(
                  "Version ${resume['revision']} · ${titled(label(resume['status']))}",
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => showDetail(
                  context,
                  ResumeDetail(id: label(resume['_id']), api: api),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class ResumeDetail extends StatelessWidget {
  const ResumeDetail({super.key, required this.id, required this.api});
  final String id;
  final CareerApi api;
  @override
  Widget build(BuildContext context) => Remote<(Json, List<Json>)>(
    interval: const Duration(seconds: 15),
    load: () async {
      final resume = object(await api.request('/resumes/$id'));
      return (resume, records(await api.request('/resumes/$id/analyses')));
    },
    builder: (data, refresh) {
      final (resume, analyses) = data;
      return PageBody(
        title: label(resume['filename'], 'Resume analysis'),
        refresh: refresh,
        children: [
          if (resume['status'] == 'ready')
            InputPanel(
              fields: const [],
              action: 'Analyze resume',
              onSave: (_) async {
                await api.request('/resumes/$id/analyze', method: 'POST');
                await refresh();
              },
            )
          else
            Text(
              label(
                resume['failure'],
                'The resume is being processed. This view updates automatically.',
              ),
            ),
          if (analyses.isEmpty)
            const Text('There are no analyses for this version yet.'),
          for (final report in analyses)
            Card(
              child: ExpansionTile(
                key: ValueKey(report['_id']),
                initiallyExpanded: report == analyses.first,
                title: Text("Estimated ATS score · ${report['overall']}/100"),
                subtitle: Text(displayDate(report['createdAt'])),
                childrenPadding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 10,
                ),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final item in records(report['criteria']))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text("${item['label']} · ${item['score']}/100"),
                      subtitle: Text(label(item['reason'])),
                    ),
                  for (final suggestion in report['feedback'] as List? ?? [])
                    Text('• $suggestion'),
                  if (label(report['summary']).isNotEmpty)
                    Text(label(report['summary'])),
                ],
              ),
            ),
        ],
      );
    },
  );
}

class MatchScreen extends ConsumerWidget {
  const MatchScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<(Map<String, String>, List<Json>)>(
      load: () async => (
        readyResumes(await api.request('/resumes')),
        records(await api.request('/jobs/matches')),
      ),
      builder: (data, refresh) {
        final (resumes, matches) = data;
        return PageBody(
          title: 'Job Match',
          refresh: refresh,
          children: [
            if (resumes.isEmpty)
              const Text(
                'Upload a resume and wait for it to finish processing before comparing a job.',
              )
            else
              InputPanel(
                fields: [
                  InputField('resumeId', 'Resume', options: resumes, min: 1),
                  const InputField('title', 'Job title', min: 2, max: 120),
                  const InputField(
                    'description',
                    'Job description',
                    min: 40,
                    max: 10000,
                    lines: 6,
                  ),
                ],
                action: 'Compare with resume',
                onSave: (values) async {
                  await api.request(
                    '/jobs/match',
                    method: 'POST',
                    data: values,
                  );
                  await refresh();
                },
              ),
            if (matches.isEmpty)
              const Text('Saved comparisons will appear here.'),
            for (final match in matches)
              Card(
                child: ExpansionTile(
                  title: Text(label(match['title'])),
                  subtitle: Text("Match · ${match['overall']}/100"),
                  children: [
                    for (final check in records(match['checks']))
                      ListTile(
                        title: Text(label(check['skill'])),
                        subtitle: Text(
                          label(
                            check['evidence'],
                            'No evidence in this resume',
                          ),
                        ),
                      ),
                    for (final recommendation
                        in match['recommendations'] as List? ?? [])
                      ListTile(
                        leading: const Icon(Icons.lightbulb_outline),
                        title: Text('$recommendation'),
                      ),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }
}

class InterviewsScreen extends ConsumerWidget {
  const InterviewsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<List<Json>>(
      load: () async => records(await api.request('/interviews')),
      builder: (interviews, refresh) => PageBody(
        title: 'Interview Lab',
        refresh: refresh,
        children: [
          InputPanel(
            fields: const [
              InputField('role', 'Target role', min: 2, max: 120),
              InputField(
                'category',
                'Interview type',
                options: {
                  'behavioral': 'Behavioral',
                  'technical': 'Technical',
                  'system-design': 'System design',
                  'hr': 'HR',
                  'coding': 'Coding',
                },
              ),
              InputField(
                'level',
                'Level',
                options: {
                  'entry': 'Entry',
                  'mid': 'Mid level',
                  'senior': 'Senior',
                },
              ),
            ],
            action: 'Start practice',
            onSave: (values) async {
              final result = object(
                await api.request(
                  '/interviews/start',
                  method: 'POST',
                  data: values,
                ),
              );
              await refresh();
              if (context.mounted) {
                showDetail(
                  context,
                  InterviewDetail(api: api, id: label(result['_id'])),
                );
              }
            },
          ),
          if (interviews.isEmpty)
            const Text(
              'Practice sessions and completed reports will appear here.',
            ),
          for (final interview in interviews)
            Card(
              child: ListTile(
                title: Text(label(interview['role'])),
                subtitle: Text(
                  interview['completedAt'] != null
                      ? 'Completed'
                      : "${interview['position']} of ${interview['total']} answered",
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => showDetail(
                  context,
                  InterviewDetail(api: api, id: label(interview['_id'])),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class InterviewDetail extends StatelessWidget {
  const InterviewDetail({super.key, required this.api, required this.id});
  final CareerApi api;
  final String id;
  @override
  Widget build(BuildContext context) => Remote<(Json, Object?)>(
    load: () async {
      final interview = object(await api.request('/interviews/$id'));
      if (interview['completedAt'] == null) return (interview, null);
      final report = object(await api.request('/interviews/$id/report'));
      return (interview, report['overall']);
    },
    builder: (data, refresh) {
      final (interview, grade) = data;
      final position = interview['position'] as int;
      final completed = interview['completedAt'] != null;
      return PageBody(
        title: label(interview['role']),
        refresh: refresh,
        children: [
          if (completed)
            Text(
              grade == null
                  ? 'Interview completed'
                  : 'Overall feedback score · $grade/100',
            )
          else ...[
            Text("Question ${position + 1} of ${interview['total']}"),
            Text(
              label(interview['question']),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            InputPanel(
              key: ValueKey(position),
              fields: const [
                InputField(
                  'answer',
                  'Your answer',
                  min: 10,
                  max: 4000,
                  lines: 6,
                ),
              ],
              action: 'Submit answer',
              onSave: (values) async {
                await api.request(
                  '/interviews/$id/answer',
                  method: 'POST',
                  data: {'position': position, 'answer': values['answer']},
                );
                await refresh();
              },
            ),
            if (position > 0)
              OutlinedButton(
                onPressed: () => runAction(context, () async {
                  await api.request('/interviews/$id/complete', method: 'POST');
                  await refresh();
                }),
                child: const Text('Finish and view report'),
              ),
          ],
          for (final turn in records(interview['turns']).reversed)
            Card(
              child: ExpansionTile(
                title: Text(label(turn['question'])),
                subtitle: Text(label(turn['feedback'])),
                children: [
                  ListTile(
                    title: const Text('Your answer'),
                    subtitle: Text(label(turn['answer'])),
                  ),
                  if (label(turn['example']).isNotEmpty)
                    ListTile(
                      title: const Text('Example answer'),
                      subtitle: Text(label(turn['example'])),
                    ),
                ],
              ),
            ),
        ],
      );
    },
  );
}
