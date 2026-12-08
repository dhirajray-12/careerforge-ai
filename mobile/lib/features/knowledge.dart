import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../ui/components.dart';
import 'account.dart';
import 'career.dart';

class KnowledgeScreen extends ConsumerWidget {
  const KnowledgeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return Remote<(List<Json>, List<Json>)>(
      interval: const Duration(seconds: 20),
      load: () async => (
        records(await api.request('/documents')),
        records(await api.request('/chat/conversations')),
      ),
      builder: (data, refresh) {
        final (documents, conversations) = data;
        return PageBody(
          title: 'Knowledge Lab',
          refresh: refresh,
          children: [
            OutlinedButton.icon(
              onPressed: () => runAction(context, () async {
                await pickUpload(api, '/documents/upload', [
                  'pdf',
                  'docx',
                  'txt',
                  'md',
                ]);
                await refresh();
              }),
              icon: const Icon(Icons.upload_file),
              label: const Text('Upload a source document'),
            ),
            if (documents.isEmpty)
              const Text('Upload files for grounded answers with citations.'),
            for (final document in documents)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.description_outlined),
                  title: Text(
                    label(document['title'], label(document['filename'])),
                  ),
                  subtitle: Text(
                    label(
                      document['reason'],
                      titled(label(document['status'])),
                    ),
                  ),
                ),
              ),
            const Divider(),
            FilledButton.icon(
              onPressed: () => editSheet(
                context,
                'New conversation',
                const [
                  InputField(
                    'title',
                    'Title',
                    value: 'New conversation',
                    min: 1,
                    max: 120,
                  ),
                ],
                'Start conversation',
                (values) async {
                  await api.request(
                    '/chat/conversations',
                    method: 'POST',
                    data: values,
                  );
                  await refresh();
                },
              ),
              icon: const Icon(Icons.add_comment_outlined),
              label: const Text('New conversation'),
            ),
            if (conversations.isEmpty)
              const Text('Saved conversations will appear here.'),
            for (final thread in conversations)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.forum_outlined),
                  title: Text(label(thread['title'])),
                  subtitle: Text(displayDate(thread['updatedAt'])),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => showDetail(
                    context,
                    ConversationScreen(api: api, id: label(thread['_id'])),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

class ConversationScreen extends StatefulWidget {
  const ConversationScreen({super.key, required this.api, required this.id});
  final CareerApi api;
  final String id;
  @override
  State<ConversationScreen> createState() => _ConversationState();
}

class _ConversationState extends State<ConversationScreen> {
  CancelToken? cancel;
  String partial = '';
  String status = '';
  String? lastQuestion;
  String? requestId;

  @override
  void dispose() {
    cancel?.cancel();
    super.dispose();
  }

  Future<void> ask(String question, Future<void> Function() refresh) async {
    final token = CancelToken();
    if (lastQuestion != question || requestId == null) {
      requestId = const Uuid().v4();
    }
    lastQuestion = question;
    setState(() {
      cancel = token;
      partial = '';
      status = 'Waiting for answer…';
    });
    try {
      var completed = false;
      await for (final event in widget.api.chat(widget.id, {
        'requestId': requestId,
        'question': question,
      }, token)) {
        if (!mounted || token.isCancelled) return;
        switch (event.type) {
          case 'status':
            setState(() => status = label(event.data['message']));
          case 'delta':
            setState(() {
              status = '';
              partial += label(event.data['text']);
            });
          case 'done':
            completed = true;
          case 'error':
            throw ApiFailure(
              null,
              label(
                event.data['message'],
                'The answer could not be generated.',
              ),
            );
        }
      }
      if (token.isCancelled) return;
      if (!completed) {
        throw const ApiFailure(
          null,
          'The connection closed before the answer finished. Retry to recover it.',
        );
      }
      requestId = null;
      await refresh();
    } on ApiFailure {
      if (!token.isCancelled) rethrow;
    } finally {
      if (mounted) {
        setState(() {
          cancel = null;
          status = '';
          partial = '';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Remote<Json>(
    load: () async =>
        object(await widget.api.request('/chat/conversations/${widget.id}')),
    builder: (thread, refresh) {
      final turns = records(thread['turns']);
      return PageBody(
        title: label(thread['title'], 'Conversation'),
        refresh: refresh,
        children: [
          InputPanel(
            key: ValueKey(turns.length),
            fields: const [
              InputField(
                'question',
                'Ask about your documents',
                min: 3,
                max: 1200,
                lines: 3,
              ),
            ],
            action: 'Ask',
            onSave: (values) => ask(values['question']!, refresh),
          ),
          if (cancel != null) ...[
            OutlinedButton(
              onPressed: () => cancel?.cancel(),
              child: const Text('Stop response'),
            ),
            if (status.isNotEmpty)
              Semantics(liveRegion: true, child: Text(status)),
            if (partial.isNotEmpty) SelectableText(partial),
          ],
          for (final turn in turns.reversed)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label(turn['question']),
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    SelectableText(label(turn['answer'])),
                    for (final citation in records(turn['citations']))
                      TextButton.icon(
                        icon: const Icon(Icons.format_quote),
                        label: Text(label(citation['title'], 'View source')),
                        onPressed: () => showDetail(
                          context,
                          Remote<Json>(
                            load: () async => object(
                              await widget.api.request(
                                "/documents/${citation['documentId']}/chunks/${citation['chunkId']}",
                              ),
                            ),
                            builder: (data, refresh) => PageBody(
                              title: label(citation['title'], 'Source'),
                              refresh: refresh,
                              children: [SelectableText(label(data['text']))],
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
        ],
      );
    },
  );
}
