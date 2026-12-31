import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

typedef AdvancedSend = Future<bool> Function(String, [Map<String, dynamic>]);

class AdvancedPanel extends StatefulWidget {
  final Map<String, dynamic> data;
  final List<Map<String, dynamic>> messages, channels;
  final String community, name;
  final bool arabic;
  final AdvancedSend send;
  final Future<void> Function() uploadDrive;
  const AdvancedPanel({
    super.key,
    required this.data,
    required this.messages,
    required this.channels,
    required this.community,
    required this.name,
    required this.arabic,
    required this.send,
    required this.uploadDrive,
  });
  @override
  State<AdvancedPanel> createState() => _AdvancedPanelState();
}

class _AdvancedPanelState extends State<AdvancedPanel> {
  String section = '', appId = '';
  String tr(String en, String ar) => widget.arabic ? ar : en;
  List<Map<String, dynamic>> rows(dynamic v) => (v as List? ?? [])
      .map((x) => Map<String, dynamic>.from(x as Map))
      .toList();
  Map<String, dynamic> map(dynamic v) =>
      Map<String, dynamic>.from(v as Map? ?? {});
  String date(dynamic n) => DateTime.fromMillisecondsSinceEpoch(
    n as int,
  ).toLocal().toString().split('.').first;
  final sections = const [
    ('moments', 'Moments', 'اللحظات', Icons.auto_awesome),
    ('events', 'Events', 'الفعاليات', Icons.event),
    ('drive', 'NEXUS Drive', 'ملفات NEXUS', Icons.folder_outlined),
    ('mini', 'Mini apps', 'التطبيقات المصغرة', Icons.dashboard_outlined),
    ('gaming', 'Gaming profiles', 'ملفات اللاعبين', Icons.sports_esports),
    ('automation', 'Automations', 'الأتمتة', Icons.auto_mode),
    (
      'assistant',
      'NEXUS Assistant',
      'مساعد NEXUS',
      Icons.auto_awesome_outlined,
    ),
    ('dna', 'NEXUS DNA', 'إعدادات NEXUS', Icons.tune),
    ('creators', 'Creator profiles', 'ملفات المنشئين', Icons.badge_outlined),
  ];
  Future<Map<String, String>?> form(
    String title,
    List<(String, String, String, bool)> fields,
  ) async {
    final controllers = {
      for (final f in fields) f.$1: TextEditingController(text: f.$3),
    };
    final result = await showDialog<Map<String, String>>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final f in fields)
                TextField(
                  controller: controllers[f.$1],
                  maxLines: f.$4 ? 4 : 1,
                  decoration: InputDecoration(labelText: f.$2),
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(tr('Cancel', 'إلغاء')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, {
              for (final e in controllers.entries) e.key: e.value.text.trim(),
            }),
            child: Text(tr('Save', 'حفظ')),
          ),
        ],
      ),
    );
    for (final c in controllers.values) {
      c.dispose();
    }
    return result;
  }

  Future<void> moment() async {
    final v = await form(tr('New moment', 'لحظة جديدة'), [
      ('text', tr('Moment', 'اللحظة'), '', true),
      (
        'hours',
        tr('Expires in hours (1–72)', 'تنتهي خلال ساعات (1–72)'),
        '24',
        false,
      ),
    ]);
    if (v != null && mounted)
      await widget.send('moment-create', {
        'text': v['text'],
        'hours': int.tryParse(v['hours'] ?? '') ?? 24,
      });
  }

  Future<void> event() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: now,
      lastDate: DateTime(now.year + 5),
    );
    if (day == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.now(),
    );
    if (time == null || !mounted) return;
    final start = DateTime(
      day.year,
      day.month,
      day.day,
      time.hour,
      time.minute,
    );
    final v = await form(tr('New event', 'فعالية جديدة'), [
      ('title', tr('Title', 'العنوان'), '', false),
      ('description', tr('Description', 'الوصف'), '', true),
      ('minutes', tr('Duration in minutes', 'المدة بالدقائق'), '60', false),
    ]);
    if (v == null || !mounted) return;
    final minutes = int.tryParse(v['minutes'] ?? '') ?? 60;
    if (minutes <= 0 || minutes > 10080) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(tr('Invalid duration', 'مدة غير صالحة'))),
      );
      return;
    }
    await widget.send('event-create', {
      'title': v['title'],
      'description': v['description'],
      'start': start.toUtc().toIso8601String(),
      'end': start.add(Duration(minutes: minutes)).toUtc().toIso8601String(),
    });
  }

  Future<void> miniCreate() async {
    final v = await form(tr('Build mini app', 'إنشاء تطبيق مصغر'), [
      ('name', tr('App name', 'اسم التطبيق'), '', false),
      ('description', tr('Description', 'الوصف'), '', false),
      (
        'tasks',
        tr('Checklist tasks, one per line', 'المهام، واحدة في كل سطر'),
        '',
        true,
      ),
    ]);
    if (v == null || !mounted) return;
    final tasks = (v['tasks'] ?? '')
        .split('\n')
        .map((x) => x.trim())
        .where((x) => x.isNotEmpty)
        .toList();
    final id = DateTime.now().microsecondsSinceEpoch.toString();
    await widget.send('mini-create', {
      'definition': {
        'name': v['name'],
        'description': v['description'],
        'widgets': [
          {'id': 'notes$id', 'type': 'notes', 'label': tr('Notes', 'ملاحظات')},
          {'id': 'count$id', 'type': 'counter', 'label': tr('Counter', 'عداد')},
          if (tasks.isNotEmpty)
            {
              'id': 'tasks$id',
              'type': 'checklist',
              'label': tr('Checklist', 'قائمة مهام'),
              'items': tasks,
            },
        ],
      },
    });
  }

  Future<void> miniChange(
    Map<String, dynamic> app,
    String id,
    Map<String, dynamic> change,
  ) async {
    await widget.send('mini-change', {
      'id': app['id'],
      'version': app['version'],
      'change': {'widget': id, ...change},
    });
  }

  Future<void> gamingProfile() async {
    final current = rows(
      map(widget.data['gaming'])['profiles'],
    ).where((p) => p['name'] == widget.name).firstOrNull;
    final v = await form(tr('Gaming profile', 'ملف اللاعب'), [
      (
        'handle',
        tr('Gaming handle', 'اسم اللاعب'),
        current?['handle'] as String? ?? widget.name,
        false,
      ),
      (
        'games',
        tr('Games, one per line', 'الألعاب، واحدة في كل سطر'),
        (current?['games'] as List? ?? []).join('\n'),
        true,
      ),
    ]);
    if (v != null)
      await widget.send('gaming-profile', {
        'handle': v['handle'],
        'games': (v['games'] ?? '')
            .split('\n')
            .map((x) => x.trim())
            .where((x) => x.isNotEmpty)
            .toList(),
      });
  }

  Future<void> achievement() async {
    final v = await form(tr('Record achievement', 'تسجيل إنجاز'), [
      ('game', tr('Game', 'اللعبة'), '', false),
      ('title', tr('Title', 'العنوان'), '', false),
      ('description', tr('Description', 'الوصف'), '', true),
    ]);
    if (v != null) await widget.send('gaming-achievement', v);
  }

  Future<void> automation([Map<String, dynamic>? rule]) async {
    final v = await form(tr('Automation rule', 'قاعدة الأتمتة'), [
      (
        'name',
        tr('Rule name', 'اسم القاعدة'),
        rule?['name'] as String? ?? '',
        false,
      ),
      (
        'phrase',
        tr('Message contains', 'الرسالة تحتوي على'),
        rule?['phrase'] as String? ?? '',
        false,
      ),
      (
        'response',
        tr('Automatic reply', 'الرد التلقائي'),
        rule?['response'] as String? ?? '',
        true,
      ),
    ]);
    if (v == null) return;
    await widget.send('automation-save', {
      if (rule != null) 'id': rule['id'],
      'rule': {
        ...v,
        'channel':
            rule?['channel'] ??
            widget.channels
                .where(
                  (c) =>
                      c['community'] == widget.community && c['kind'] == 'text',
                )
                .firstOrNull?['id'] ??
            '',
      },
    });
  }

  Future<void> dnaImport() async {
    final v = await form(tr('Import NEXUS DNA', 'استيراد إعدادات NEXUS'), [
      (
        'json',
        tr('Configuration JSON', 'إعدادات JSON'),
        const JsonEncoder.withIndent('  ').convert(widget.data['config']),
        true,
      ),
    ]);
    if (v == null || !mounted) return;
    try {
      final config = jsonDecode(v['json'] ?? '');
      if (config is! Map) throw const FormatException('Expected JSON object');
      await widget.send('config-import', {'config': config});
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget action(String label, VoidCallback fn) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: FilledButton(onPressed: fn, child: Text(label)),
    );
    Widget card(
      String title,
      String subtitle, {
      Widget? trailing,
      VoidCallback? onTap,
    }) => Card(
      child: ListTile(
        title: Text(title),
        subtitle: Text(subtitle),
        trailing: trailing,
        onTap: onTap,
      ),
    );
    final children = <Widget>[];
    if (section.isEmpty) {
      for (final s in sections) {
        children.add(
          ListTile(
            leading: Icon(s.$4),
            title: Text(tr(s.$2, s.$3)),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => setState(() {
              section = s.$1;
              appId = '';
            }),
          ),
        );
      }
    } else {
      children.add(
        TextButton.icon(
          onPressed: () => setState(() {
            if (appId.isNotEmpty) {
              appId = '';
            } else {
              section = '';
            }
          }),
          icon: const Icon(Icons.arrow_back),
          label: Text(tr('Back', 'رجوع')),
        ),
      );
      if (section == 'moments') {
        children.add(action(tr('New moment', 'لحظة جديدة'), moment));
        for (final m in rows(widget.data['moments']).where(
          (m) =>
              m['community'] == widget.community &&
              (m['expiresAt'] as int) > DateTime.now().millisecondsSinceEpoch,
        )) {
          children.add(
            card('${m['author']}', '${m['text']}\n${date(m['expiresAt'])}'),
          );
        }
      } else if (section == 'events') {
        children.add(action(tr('New event', 'فعالية جديدة'), event));
        for (final e in rows(widget.data['events']).where(
          (e) =>
              e['community'] == widget.community &&
              (e['end'] as int) > DateTime.now().millisecondsSinceEpoch,
        )) {
          final attendees = rows(e['attendees']);
          children.add(
            card(
              '${e['title']}',
              '${date(e['start'])}\n${e['description']}\n${tr('Going', 'سيحضر')}: ${attendees.where((a) => a['status'] == 'going').length}',
            ),
          );
          children.add(
            Wrap(
              spacing: 6,
              children: [
                for (final s in [
                  ('going', 'Going', 'سأحضر'),
                  ('maybe', 'Maybe', 'ربما'),
                  ('none', 'Clear RSVP', 'إلغاء الرد'),
                ])
                  OutlinedButton(
                    onPressed: () => widget.send('event-rsvp', {
                      'id': e['id'],
                      'status': s.$1,
                    }),
                    child: Text(tr(s.$2, s.$3)),
                  ),
              ],
            ),
          );
        }
      } else if (section == 'drive') {
        children.add(action(tr('Upload file', 'رفع ملف'), widget.uploadDrive));
        for (final f in rows(widget.data['drive'])) {
          children.add(card('${f['name']}', '${f['folder']} · ${f['size']} B'));
        }
        children.add(
          Text(
            tr(
              'File downloads are available in the browser workspace.',
              'تنزيل الملفات متاح في مساحة الويب.',
            ),
          ),
        );
      } else if (section == 'mini') {
        final apps = rows(widget.data['miniApps']);
        final app = apps.where((a) => a['id'] == appId).firstOrNull;
        if (app == null) {
          children.add(
            action(tr('Build mini app', 'إنشاء تطبيق مصغر'), miniCreate),
          );
          for (final a in apps) {
            final d = map(a['definition']);
            children.add(
              card(
                '${d['name']}',
                '${d['description']}',
                onTap: () => setState(() => appId = a['id'] as String),
              ),
            );
          }
        } else {
          final d = map(app['definition']), values = map(app['values']);
          children.add(
            Text('${d['name']}', style: Theme.of(context).textTheme.titleLarge),
          );
          for (final w in rows(d['widgets'])) {
            final id = w['id'] as String;
            if (w['type'] == 'counter') {
              children.add(
                card(
                  '${w['label']}',
                  '${values[id]}',
                  trailing: Wrap(
                    children: [
                      IconButton(
                        onPressed: () => miniChange(app, id, {'delta': -1}),
                        icon: const Icon(Icons.remove),
                      ),
                      IconButton(
                        onPressed: () => miniChange(app, id, {'delta': 1}),
                        icon: const Icon(Icons.add),
                      ),
                    ],
                  ),
                ),
              );
            } else if (w['type'] == 'notes') {
              children.add(
                card(
                  '${w['label']}',
                  '${values[id] ?? ''}',
                  onTap: () async {
                    final v = await form('${w['label']}', [
                      (
                        'value',
                        tr('Notes', 'ملاحظات'),
                        '${values[id] ?? ''}',
                        true,
                      ),
                    ]);
                    if (v != null)
                      await miniChange(app, id, {'value': v['value']});
                  },
                ),
              );
            } else if (w['type'] == 'checklist') {
              final items = List<String>.from(w['items'] as List),
                  checked = List<bool>.from(values[id] as List);
              for (var i = 0; i < items.length; i++) {
                final index = i;
                children.add(
                  CheckboxListTile(
                    title: Text(items[i]),
                    value: checked[i],
                    onChanged: (v) =>
                        miniChange(app, id, {'index': index, 'value': v}),
                  ),
                );
              }
            }
          }
        }
      } else if (section == 'gaming') {
        final gaming = map(widget.data['gaming']),
            profiles = rows(gaming['profiles']);
        children.add(
          action(tr('Edit gaming profile', 'تعديل ملف اللاعب'), gamingProfile),
        );
        if (profiles.any((p) => p['name'] == widget.name))
          children.add(
            action(tr('Record achievement', 'تسجيل إنجاز'), achievement),
          );
        for (final p in profiles) {
          children.add(
            card(
              '${p['handle']}',
              '${p['name']} · ${(p['games'] as List).join(', ')}',
            ),
          );
          for (final a in rows(
            gaming['achievements'],
          ).where((a) => a['name'] == p['name'])) {
            children.add(
              card('${a['game']} · ${a['title']}', '${a['description']}'),
            );
          }
        }
      } else if (section == 'automation') {
        children.add(action(tr('New rule', 'قاعدة جديدة'), () => automation()));
        for (final r in rows(widget.data['automations'])) {
          children.add(
            card(
              '${r['name']}',
              '${r['phrase']} → ${r['response']}',
              trailing: Switch(
                value: r['enabled'] == true,
                onChanged: (v) => widget.send('automation-toggle', {
                  'id': r['id'],
                  'enabled': v,
                }),
              ),
              onTap: () => automation(r),
            ),
          );
        }
      } else if (section == 'assistant') {
        children.add(
          Text(tr('Recent message excerpts', 'مقتطفات الرسائل الأخيرة')),
        );
        final ids = widget.channels
            .where((c) => c['community'] == widget.community)
            .map((c) => c['id'])
            .toSet();
        final recent = widget.messages
            .where(
              (m) =>
                  ids.contains(m['channel']) &&
                  (m['text'] as String? ?? '').isNotEmpty,
            )
            .toList()
            .reversed
            .take(5);
        for (final m in recent) {
          children.add(card('${m['author']}', '${m['text']}'));
        }
        children.add(
          Text(
            tr(
              'Model generation is available in the browser workspace.',
              'توليد الموديلات متاح في مساحة الويب.',
            ),
          ),
        );
      } else if (section == 'dna') {
        final config = const JsonEncoder.withIndent(
          '  ',
        ).convert(widget.data['config']);
        children.add(SelectableText(config));
        children.add(
          action(
            tr('Copy configuration', 'نسخ الإعدادات'),
            () => Clipboard.setData(ClipboardData(text: config)),
          ),
        );
        children.add(
          action(tr('Import configuration', 'استيراد الإعدادات'), dnaImport),
        );
        for (final h in rows(widget.data['history'])) {
          children.add(
            card(
              '${h['id']}',
              h['createdAt'] == 0
                  ? tr('Baseline', 'الأساس')
                  : date(h['createdAt']),
              trailing: TextButton(
                onPressed: () =>
                    widget.send('config-rollback', {'id': h['id']}),
                child: Text(tr('Restore', 'استعادة')),
              ),
            ),
          );
        }
      } else if (section == 'creators') {
        final creators = map(widget.data['creators']),
            profiles = rows(creators['profiles']);
        final mine = profiles
            .where((p) => p['name'] == widget.name)
            .firstOrNull;
        children.add(
          action(tr('Edit creator profile', 'تعديل ملف المنشئ'), () async {
            final v = await form(tr('Creator profile', 'ملف المنشئ'), [
              (
                'bio',
                tr('Biography', 'نبذة'),
                mine?['bio'] as String? ?? '',
                true,
              ),
            ]);
            if (v != null) await widget.send('creator-profile', v);
          }),
        );
        for (final p in profiles) {
          children.add(card('${p['name']}', '${p['bio']}'));
        }
      }
    }
    return ListView(padding: const EdgeInsets.all(16), children: children);
  }
}
