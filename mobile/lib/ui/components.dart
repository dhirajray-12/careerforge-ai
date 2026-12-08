import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../core/api.dart';

class ErrorText extends StatelessWidget {
  const ErrorText(this.message, {super.key});
  final String message;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Text(
        message,
        style: TextStyle(color: Theme.of(context).colorScheme.error),
      ),
    ),
  );
}

class RetryPanel extends StatelessWidget {
  const RetryPanel({super.key, required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(20),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        ErrorText(message),
        OutlinedButton.icon(
          onPressed: onRetry,
          icon: const Icon(Icons.refresh),
          label: const Text('Retry'),
        ),
      ],
    ),
  );
}

class PageBody extends StatelessWidget {
  const PageBody({
    super.key,
    required this.title,
    required this.children,
    this.refresh,
  });
  final String title;
  final List<Widget> children;
  final Future<void> Function()? refresh;
  @override
  Widget build(BuildContext context) {
    final content = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
      children: [
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 820),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(title, style: Theme.of(context).textTheme.headlineMedium),
                const SizedBox(height: 16),
                for (final child in children)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: child,
                  ),
              ],
            ),
          ),
        ),
      ],
    );
    return refresh == null
        ? content
        : RefreshIndicator(onRefresh: refresh!, child: content);
  }
}

class Remote<T> extends StatefulWidget {
  const Remote({
    super.key,
    required this.load,
    required this.builder,
    this.interval,
  });
  final Future<T> Function() load;
  final Widget Function(T data, Future<void> Function() refresh) builder;
  final Duration? interval;
  @override
  State<Remote<T>> createState() => _RemoteState<T>();
}

class _RemoteState<T> extends State<Remote<T>> with WidgetsBindingObserver {
  T? _data;
  String? _error;
  Future<void>? _pending;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    refresh();
    if (widget.interval case final interval?) {
      _timer = Timer.periodic(interval, (_) {
        if (WidgetsBinding.instance.lifecycleState ==
                AppLifecycleState.resumed &&
            ModalRoute.of(context)?.isCurrent != false) {
          refresh();
        }
      });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        ModalRoute.of(context)?.isCurrent != false) {
      refresh();
    }
  }

  Future<void> refresh() =>
      _pending ??= _load().whenComplete(() => _pending = null);
  Future<void> _load() async {
    try {
      final data = await widget.load();
      if (mounted) {
        setState(() {
          _data = data;
          _error = null;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is ApiFailure
              ? error.message
              : 'This view could not be loaded.',
        );
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return _error != null
        ? RetryPanel(message: _error!, onRetry: refresh)
        : data == null
        ? const Center(
            child: CircularProgressIndicator(semanticsLabel: 'Loading'),
          )
        : widget.builder(data, refresh);
  }
}

class InputField {
  const InputField(
    this.id,
    this.title, {
    this.min = 0,
    this.max,
    this.value = '',
    this.lines = 1,
    this.secret = false,
    this.keyboard,
    this.options,
  });
  final String id;
  final String title;
  final String value;
  final int min;
  final int? max;
  final int lines;
  final bool secret;
  final TextInputType? keyboard;
  final Map<String, String>? options;
}

class InputPanel extends StatefulWidget {
  const InputPanel({
    super.key,
    required this.fields,
    required this.action,
    required this.onSave,
    this.success,
  });
  final List<InputField> fields;
  final String action;
  final Future<void> Function(Map<String, String>) onSave;
  final String? success;
  @override
  State<InputPanel> createState() => _InputPanelState();
}

class _InputPanelState extends State<InputPanel> {
  final key = GlobalKey<FormState>();
  final values = <String, String>{};
  bool busy = false;
  String? error;
  bool saved = false;

  Future<void> save() async {
    if (busy || !key.currentState!.validate()) return;
    key.currentState!.save();
    setState(() {
      busy = true;
      error = null;
      saved = false;
    });
    try {
      await widget.onSave(Map.of(values));
      if (mounted) setState(() => saved = true);
    } catch (failure) {
      if (mounted) {
        setState(
          () => error = failure is ApiFailure
              ? failure.message
              : 'The action could not be completed.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Form(
    key: key,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final field in widget.fields)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: field.options != null
                ? DropdownButtonFormField<String>(
                    decoration: InputDecoration(labelText: field.title),
                    initialValue: field.options!.containsKey(field.value)
                        ? field.value
                        : field.options!.keys.firstOrNull,
                    isExpanded: true,
                    items: [
                      for (final option in field.options!.entries)
                        DropdownMenuItem(
                          value: option.key,
                          child: Text(
                            option.value,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                    ],
                    onChanged: busy ? null : (_) {},
                    validator: (value) =>
                        field.min > 0 && (value == null || value.isEmpty)
                        ? 'Choose an option'
                        : null,
                    onSaved: (value) => values[field.id] = value ?? '',
                  )
                : TextFormField(
                    initialValue: field.value,
                    decoration: InputDecoration(labelText: field.title),
                    keyboardType: field.keyboard,
                    maxLines: field.lines,
                    maxLength: field.max,
                    obscureText: field.secret,
                    enableSuggestions: !field.secret,
                    autocorrect: !field.secret,
                    enabled: !busy,
                    autofillHints: field.secret
                        ? const [AutofillHints.password]
                        : field.keyboard == TextInputType.emailAddress
                        ? const [AutofillHints.email]
                        : null,
                    validator: (raw) {
                      final value = field.secret
                          ? raw ?? ''
                          : raw?.trim() ?? '';
                      if (value.length < field.min) {
                        return 'Enter at least ${field.min} characters';
                      }
                      if (field.secret && utf8.encode(value).length > 72) {
                        return 'Use a password no longer than 72 UTF-8 bytes';
                      }
                      if (field.keyboard == TextInputType.emailAddress &&
                          !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                              .hasMatch(value)) {
                        return 'Enter a valid email address';
                      }
                      return null;
                    },
                    onSaved: (value) => values[field.id] = field.secret
                        ? value ?? ''
                        : value?.trim() ?? '',
                  ),
          ),
        FilledButton(
          onPressed: busy ? null : save,
          child: Text(busy ? 'Working…' : widget.action),
        ),
        if (error case final message?) ErrorText(message),
        if (saved && widget.success != null)
          Semantics(liveRegion: true, child: Text(widget.success!)),
      ],
    ),
  );
}

Future<void> editSheet(
  BuildContext context,
  String title,
  List<InputField> fields,
  String action,
  Future<void> Function(Map<String, String>) save,
) => showDialog<void>(
  context: context,
  useRootNavigator: false,
  builder: (sheet) => AlertDialog(
    title: Text(title),
    content: SizedBox(
      width: 420,
      child: SingleChildScrollView(
        child: InputPanel(
          fields: fields,
          action: action,
          onSave: (values) async {
            await save(values);
            if (sheet.mounted) Navigator.of(sheet).pop();
          },
        ),
      ),
    ),
  ),
);

Future<void> runAction(
  BuildContext context,
  Future<void> Function() action,
) async {
  try {
    await action();
  } catch (error) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            error is ApiFailure
                ? error.message
                : 'The action could not be completed.',
          ),
        ),
      );
    }
  }
}

String displayDate(Object? value) {
  final text = label(value);
  return text.length >= 10 ? text.substring(0, 10) : text;
}

String titled(String value) => value
    .split(RegExp(r'[-_]'))
    .map(
      (word) => word.isEmpty ? '' : word[0].toUpperCase() + word.substring(1),
    )
    .join(' ');
