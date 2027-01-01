import 'dart:math';
import 'dart:convert';
import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:file_selector/file_selector.dart';
import 'package:audioplayers/audioplayers.dart';
import 'package:url_launcher/url_launcher.dart';

import 'transport.dart';
import 'transport_base.dart';
import 'call_page.dart';
import 'nexus_backdrop.dart';
import 'advanced_panel.dart';

void main() => runApp(const NexusApp());

String defaultEndpoint() {
  if (kIsWeb) return Uri.base.origin;
  if (defaultTargetPlatform == TargetPlatform.android)
    return 'http://10.0.2.2:53189';
  return 'http://127.0.0.1:53189';
}

const nexusAccentColors = <(String, String, String)>[
  ('Violet', 'بنفسجي', '#8274f5'),
  ('Blue', 'أزرق', '#3b82f6'),
  ('Teal', 'فيروزي', '#14b8a6'),
  ('Green', 'أخضر', '#22a06b'),
  ('Orange', 'برتقالي', '#f08c46'),
  ('Rose', 'وردي', '#e85d9e'),
];

Uri? findSupportedMediaLink(String text) {
  final matches = RegExp(
    r'https?://[^\s<>"\x27`]+',
    caseSensitive: false,
  ).allMatches(text);
  for (final match in matches) {
    final candidate = match
        .group(0)!
        .replaceFirst(RegExp(r'[\])}>.,!?;:]+$'), '');
    final uri = Uri.tryParse(candidate);
    if (uri == null || !['http', 'https'].contains(uri.scheme)) continue;
    final host = uri.host.toLowerCase();
    final segments = uri.pathSegments;
    if ({
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtu.be',
      'youtube-nocookie.com',
      'www.youtube-nocookie.com',
    }.contains(host)) {
      final videoId = host == 'youtu.be'
          ? (segments.isNotEmpty ? segments.first : '')
          : segments.isNotEmpty && segments.first == 'watch'
          ? uri.queryParameters['v'] ?? ''
          : segments.length > 1 &&
                ['shorts', 'live', 'embed'].contains(segments.first)
          ? segments[1]
          : '';
      final playlist = uri.queryParameters['list'] ?? '';
      if (RegExp(r'^[\w-]{11}$').hasMatch(videoId) ||
          (segments.isNotEmpty &&
              segments.first == 'playlist' &&
              RegExp(r'^[\w-]{10,100}$').hasMatch(playlist)))
        return uri;
    }
    if (host == 'spotify.link' && uri.pathSegments.isNotEmpty) return uri;
    if ({'open.spotify.com', 'www.open.spotify.com'}.contains(host)) {
      final parts = [...segments];
      if (parts.isNotEmpty && parts.first == 'embed') parts.removeAt(0);
      if (parts.isNotEmpty &&
          RegExp(
            r'^intl-[a-z]{2}(?:-[a-z]{2})?$',
            caseSensitive: false,
          ).hasMatch(parts.first))
        parts.removeAt(0);
      if (parts.length >= 2 &&
          [
            'track',
            'album',
            'playlist',
            'artist',
            'show',
            'episode',
          ].contains(parts.first) &&
          RegExp(r'^[a-z\d]{22}$', caseSensitive: false).hasMatch(parts[1]))
        return uri;
    }
  }
  return null;
}

class NexusApp extends StatefulWidget {
  final WorkspaceTransport Function(String)? transportFactory;
  final Future<XFile?> Function()? filePicker;
  const NexusApp({super.key, this.transportFactory, this.filePicker});
  @override
  State<NexusApp> createState() => _NexusAppState();
}

class _NexusAppState extends State<NexusApp> {
  late WorkspaceTransport transport;
  late BuildContext uiContext;
  String endpoint = defaultEndpoint();
  String serverUser = '', serverPassword = '';
  String actor =
      '${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(1 << 30)}';
  String name = 'Guest', avatarUrl = '';
  String community = 'home', channel = 'general', search = '';
  String screen = 'chat', brand = 'NEXUS';
  List<String> localThemes = [];
  Color accent = const Color(0xff8274f5);
  Map<String, dynamic> themeTokens = {};
  List<Map<String, dynamic>> themes = [], bots = [];
  List<String> installedBots = [], installedThemes = [];
  final List<String> notifications = [];
  final Set<String> savedMessages = {};
  final Set<String> favoritePeople = {};
  final peopleSearch = TextEditingController();
  final inboxSearch = TextEditingController();
  String inboxChannel = '', inboxAuthor = '';
  bool inboxPinnedOnly = false, inboxAttachmentsOnly = false;
  String selectedPerson = '';
  Map<String, dynamic> sharedMusic = {};
  AudioPlayer? musicPlayer;
  String? playingTrack;
  bool listening = false, musicPlaying = false;
  bool connected = false, light = false, arabic = false;
  int revision = -1;
  List<Map<String, dynamic>> communities = [], channels = [], messages = [];
  Map<String, dynamic> reactions = {}, advanced = {};
  String appliedDnaRevision = '';
  final composer = TextEditingController();
  XFile? pendingFile;
  bool submitting = false;

  String tr(String en, String ar) => arabic ? ar : en;
  List<Map<String, dynamic>> rows(dynamic value) => (value as List? ?? [])
      .map((e) => Map<String, dynamic>.from(e as Map))
      .toList();

  @override
  void initState() {
    super.initState();
    connect();
  }

  void connect() {
    transport = widget.transportFactory != null
        ? widget.transportFactory!(endpoint)
        : createTransport(
            endpoint,
            username: serverUser,
            password: serverPassword,
          );
    final current = transport;
    transport.listen(
      () {
        if (identical(current, transport)) refresh();
      },
      () {
        if (mounted && identical(current, transport))
          setState(() => connected = false);
      },
    );
    refresh();
  }

  void receive(Map<String, dynamic> result) {
    if (!mounted || (result['revision'] as int? ?? -1) < revision) return;
    final data = result['data'] as Map<String, dynamic>;
    setState(() {
      if (connected && (result['revision'] as int) > revision) {
        final known = messages.map((m) => m['id']).toSet();
        final incoming = rows(data['messages']);
        for (final m in incoming) {
          if (known.contains(m['id']) || m['authorId'] == actor) continue;
          final parent = incoming
              .where((p) => p['id'] == m['replyTo'])
              .firstOrNull;
          if (parent?['authorId'] == actor ||
              (m['text'] as String).contains('@$name')) {
            notifications.insert(0, m['id'] as String);
          }
        }
        if (notifications.length > 500)
          notifications.removeRange(500, notifications.length);
      }
      revision = result['revision'] as int;
      communities = rows(data['communities']);
      channels = rows(data['channels']);
      messages = rows(data['messages']);
      advanced = Map<String, dynamic>.from(data['advanced'] as Map? ?? {});
      final dnaRevision = advanced['configRevision'] as String? ?? '';
      if (dnaRevision.isNotEmpty &&
          dnaRevision != 'baseline' &&
          dnaRevision != appliedDnaRevision) {
        final config = Map<String, dynamic>.from(
          advanced['config'] as Map? ?? {},
        );
        final branding = Map<String, dynamic>.from(
          config['branding'] as Map? ?? {},
        );
        final theme = Map<String, dynamic>.from(config['theme'] as Map? ?? {});
        if (branding['name'] is String) brand = branding['name'] as String;
        if (branding['language'] is String)
          arabic = branding['language'] == 'ar';
        if (theme['mode'] is String) light = theme['mode'] == 'light';
        if (theme['accent'] is String &&
            RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(theme['accent'] as String)) {
          accent = parseColor(theme['accent'] as String);
        }
        themeTokens = {...defaultThemeTokens(light), ...theme};
        appliedDnaRevision = dnaRevision;
      }
      themes = rows(data['themes']);
      bots = rows(data['bots']);
      installedBots = List<String>.from(data['installedBots'] as List? ?? []);
      sharedMusic = Map<String, dynamic>.from(data['music'] as Map? ?? {});
      reactions = Map<String, dynamic>.from(data['reactions'] as Map);
      final selection = result['selection'] as Map?;
      if (selection != null) {
        community = selection['community'] as String;
        channel = selection['channel'] as String;
      }
      if (!communities.any((c) => c['id'] == community)) community = 'home';
      if (!channels.any(
        (c) => c['id'] == channel && c['community'] == community,
      )) {
        final available = channels.where(
          (c) => c['community'] == community && c['kind'] == 'text',
        );
        if (available.isNotEmpty) channel = available.first['id'] as String;
      }
      connected = true;
    });
    if (listening) unawaited(syncMusic());
  }

  Future<void> syncMusic() async {
    final player = musicPlayer;
    if (player == null) return;
    final queue = rows(sharedMusic['queue']);
    final playing =
        listening && sharedMusic['playing'] == true && queue.isNotEmpty;
    try {
      if (!playing) {
        await player.pause();
        musicPlaying = false;
        return;
      }
      final id = queue.first['id'] as String;
      final started = sharedMusic['startedAt'] as int?;
      final offset =
          ((sharedMusic['offset'] as num? ?? 0) * 1000).round() +
          (started == null
              ? 0
              : (DateTime.now().millisecondsSinceEpoch - started)
                    .clamp(0, 1 << 40)
                    .toInt());
      if (playingTrack != id) {
        playingTrack = id;
        await player.play(
          UrlSource('$endpoint/api/attachments/$id'),
          position: Duration(milliseconds: offset),
        );
      } else if (!musicPlaying) {
        await player.seek(Duration(milliseconds: offset));
        await player.resume();
      }
      musicPlaying = true;
    } catch (e) {
      playingTrack = null;
      musicPlaying = false;
      if (mounted) notice(e);
    }
  }

  Future<void> toggleListening() async {
    if (musicPlayer == null) {
      final player = AudioPlayer();
      musicPlayer = player;
      player.onPlayerComplete.listen((_) {
        musicPlaying = false;
        if (listening && sharedMusic['playing'] == true) {
          send('music-next', {'startedAt': sharedMusic['startedAt']});
        }
      });
    }
    setState(() => listening = !listening);
    await syncMusic();
  }

  Future<void> refresh() async {
    final current = transport;
    try {
      final result = await current.getWorkspace();
      if (identical(current, transport)) receive(result);
    } catch (_) {
      if (mounted && identical(current, transport))
        setState(() => connected = false);
    }
  }

  void notice(Object error) {
    if (mounted)
      ScaffoldMessenger.of(
        uiContext,
      ).showSnackBar(SnackBar(content: Text('$error')));
  }

  Future<bool> send(
    String type, [
    Map<String, dynamic> fields = const {},
  ]) async {
    try {
      final result = await transport.send({
        'type': type,
        'community': community,
        'channel': channel,
        'actor': actor,
        'name': name,
        ...fields,
      });
      receive(result);
      return true;
    } catch (e) {
      notice(e);
      return false;
    }
  }

  @override
  void dispose() {
    transport.close();
    composer.dispose();
    peopleSearch.dispose();
    inboxSearch.dispose();
    musicPlayer?.dispose();
    super.dispose();
  }

  Future<void> prompt(
    String title,
    String label,
    Future<void> Function(String) submit,
  ) async {
    final controller = TextEditingController();
    final value = await showDialog<String>(
      context: uiContext,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLength: 4000,
          decoration: InputDecoration(labelText: label),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(tr('Cancel', 'إلغاء')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            child: Text(tr('Save', 'حفظ')),
          ),
        ],
      ),
    );
    controller.dispose();
    if (value != null && value.isNotEmpty) await submit(value);
  }

  Future<void> settings() async {
    final url = TextEditingController(text: endpoint);
    final display = TextEditingController(text: name);
    final avatar = TextEditingController(text: avatarUrl);
    final username = TextEditingController(text: serverUser);
    final password = TextEditingController(text: serverPassword);
    bool nextLight = light, nextArabic = arabic;
    Color nextAccent = accent;
    final result = await showDialog<bool>(
      context: uiContext,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: Text(tr('Settings', 'الإعدادات')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: url,
                  decoration: InputDecoration(
                    labelText: tr('Server URL', 'عنوان الخادم'),
                  ),
                ),
                TextField(
                  controller: username,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: tr(
                      'Server account (optional)',
                      'حساب الخادم (اختياري)',
                    ),
                  ),
                ),
                TextField(
                  controller: password,
                  obscureText: true,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: tr('Server password', 'كلمة مرور الخادم'),
                  ),
                ),
                TextField(
                  controller: display,
                  maxLength: 40,
                  decoration: InputDecoration(
                    labelText: tr('Display name', 'الاسم المعروض'),
                  ),
                ),
                TextField(
                  controller: avatar,
                  maxLength: 2048,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: tr('Profile photo URL (HTTPS)', 'رابط صورة الحساب (HTTPS)'),
                    hintText: 'https://example.com/photo.jpg',
                  ),
                ),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(tr('Accent color', 'لون الواجهة')),
                  ),
                ),
                Wrap(
                  spacing: 4,
                  runSpacing: 4,
                  children: [
                    for (final (english, arabicName, hex) in nexusAccentColors)
                      ChoiceChip(
                        label: Text(tr(english, arabicName)),
                        selected: nextAccent == parseColor(hex),
                        selectedColor: parseColor(hex).withValues(alpha: 0.25),
                        avatar: Icon(
                          Icons.circle,
                          color: parseColor(hex),
                          size: 18,
                        ),
                        onSelected: (_) =>
                            update(() => nextAccent = parseColor(hex)),
                      ),
                  ],
                ),
                SwitchListTile(
                  title: Text(tr('Light theme', 'المظهر الفاتح')),
                  value: nextLight,
                  onChanged: (v) => update(() => nextLight = v),
                ),
                SwitchListTile(
                  title: const Text('العربية'),
                  value: nextArabic,
                  onChanged: (v) => update(() => nextArabic = v),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(tr('Cancel', 'إلغاء')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(tr('Save', 'حفظ')),
            ),
          ],
        ),
      ),
    );
    final nextUrl = url.text.trim().replaceFirst(RegExp(r'/$'), '');
    final nextName = display.text.trim();
    final nextAvatar = avatar.text.trim();
    final nextUser = username.text.trim();
    final nextPassword = password.text;
    url.dispose();
    display.dispose();
    avatar.dispose();
    username.dispose();
    password.dispose();
    if (result != true || !mounted) return;
    final uri = Uri.tryParse(nextUrl);
    if (uri == null ||
        !['http', 'https'].contains(uri.scheme) ||
        uri.host.isEmpty) {
      notice('Enter a valid server URL.');
      return;
    }
    if (nextAvatar.isNotEmpty) {
      final photo = Uri.tryParse(nextAvatar);
      if (photo == null ||
          photo.scheme != 'https' ||
          photo.host.isEmpty ||
          photo.userInfo.isNotEmpty) {
        notice('Profile photo must use a valid public HTTPS URL.');
        return;
      }
    }
    if ((nextUser.isEmpty) != nextPassword.isEmpty) {
      notice('Enter both server account and password, or leave both empty.');
      return;
    }
    if (nextUser.isNotEmpty &&
        uri.scheme != 'https' &&
        !['localhost', '127.0.0.1', '::1'].contains(uri.host)) {
      notice('Use HTTPS when sending server credentials over a network.');
      return;
    }
    final credentialsChanged =
        serverUser != nextUser || serverPassword != nextPassword;
    final themeModeChanged = light != nextLight;
    setState(() {
      light = nextLight;
      if (themeModeChanged) themeTokens = defaultThemeTokens(nextLight);
      arabic = nextArabic;
      accent = nextAccent;
      name = nextName.isEmpty ? name : nextName;
      avatarUrl = nextAvatar;
      serverUser = nextUser;
      serverPassword = nextPassword;
    });
    if (endpoint != nextUrl || credentialsChanged) {
      transport.close();
      setState(() {
        endpoint = nextUrl;
        revision = -1;
        connected = false;
      });
      connect();
    }
  }

  void selectCommunity(String id) {
    final available = channels.where(
      (c) => c['community'] == id && c['kind'] == 'text',
    );
    if (available.isEmpty) return;
    setState(() {
      community = id;
      channel = available.first['id'] as String;
      search = '';
      screen = 'chat';
    });
  }

  void joinCall(bool video) {
    Navigator.of(uiContext).push(
      MaterialPageRoute(
        builder: (_) => CallPage(
          transport: transport,
          room: channel,
          video: video,
          arabic: arabic,
          displayName: name,
          avatarUrl: avatarUrl.isEmpty ? null : avatarUrl,
        ),
      ),
    );
  }

  Widget navigation() {
    final visible = channels.where((c) => c['community'] == community).toList();
    return Material(
      color: Theme.of(uiContext).colorScheme.surfaceContainer,
      child: ListView(
        children: [
          const Padding(
            padding: EdgeInsets.all(16),
            child: Text(
              'NEXUS',
              style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
            ),
          ),
          ListTile(
            title: Text(tr('Communities', 'المجتمعات')),
            trailing: IconButton(
              icon: const Icon(Icons.add),
              onPressed: () => prompt(
                tr('New community', 'مجتمع جديد'),
                tr('Name', 'الاسم'),
                (v) async {
                  await send('community', {'name': v});
                },
              ),
            ),
          ),
          for (final c in communities)
            ListTile(
              selected: c['id'] == community,
              leading: const Icon(Icons.groups_outlined),
              title: Text(c['name'] as String),
              onTap: () {
                selectCommunity(c['id'] as String);
                closeDrawer();
              },
            ),
          const Divider(),
          for (final item in [
            (
              'inbox',
              Icons.inbox_outlined,
              tr('Unified Inbox', 'صندوق الوارد'),
            ),
            (
              'notifications',
              Icons.notifications_outlined,
              tr('Notifications', 'الإشعارات'),
            ),
            (
              'saved',
              Icons.bookmark_outline,
              tr('Saved messages', 'الرسائل المحفوظة'),
            ),
            ('people', Icons.people_outline, tr('People', 'الأشخاص')),
            ('music', Icons.music_note, tr('Music bot', 'بوت الموسيقى')),
            (
              'advanced',
              Icons.dashboard_customize_outlined,
              tr('Advanced tools', 'الأدوات المتقدمة'),
            ),
            (
              'market',
              Icons.extension_outlined,
              tr('Marketplace', 'سوق الإضافات'),
            ),
            ('studio', Icons.code, tr('Developer Studio', 'استوديو المطور')),
            (
              'build',
              Icons.palette_outlined,
              tr('My NEXUS Build', 'بناء NEXUS الخاص بي'),
            ),
          ])
            ListTile(
              leading: Icon(item.$2),
              title: Text(item.$3),
              selected: screen == item.$1,
              onTap: () {
                setState(() => screen = item.$1);
                closeDrawer();
              },
            ),
          const Divider(),
          ListTile(
            title: Text(tr('Channels', 'القنوات')),
            trailing: IconButton(
              icon: const Icon(Icons.add),
              onPressed: () => prompt(
                tr('New channel', 'قناة جديدة'),
                tr('Name', 'الاسم'),
                (v) async {
                  await send('channel', {'name': v, 'kind': 'text'});
                },
              ),
            ),
          ),
          for (final c in visible)
            ListTile(
              selected: c['id'] == channel,
              leading: const Icon(Icons.tag),
              title: Text(c['name'] as String),
              onTap: () {
                setState(() {
                  channel = c['id'] as String;
                  search = '';
                  screen = 'chat';
                });
                closeDrawer();
              },
            ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.settings_outlined),
            title: Text(tr('Settings', 'الإعدادات')),
            onTap: () {
              closeDrawer();
              settings();
            },
          ),
        ],
      ),
    );
  }

  void closeDrawer() {
    if (MediaQuery.sizeOf(uiContext).width < 800) Navigator.of(uiContext).pop();
  }

  Widget messageView(Map<String, dynamic> m) {
    final id = m['id'] as String;
    final actors = reactions[id] as List? ?? [];
    final own = m['authorId'] == actor;
    final parent = messages.where((x) => x['id'] == m['replyTo']).firstOrNull;
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  child: Text(
                    (m['author'] as String).substring(0, 1).toUpperCase(),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    m['author'] as String,
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                if (m['pinned'] == true) const Icon(Icons.push_pin, size: 16),
                PopupMenuButton<String>(
                  onSelected: (v) async {
                    if (v == 'reply') {
                      await prompt(
                        tr('Reply', 'رد'),
                        tr('Message', 'الرسالة'),
                        (text) async {
                          await send('reply', {'parent': id, 'text': text});
                        },
                      );
                    } else if (v == 'save') {
                      setState(() {
                        if (!savedMessages.remove(id)) savedMessages.add(id);
                      });
                    } else if (v == 'pin') {
                      await send('pin', {'id': id});
                    } else if (v == 'edit') {
                      await prompt(
                        tr('Edit message', 'تعديل الرسالة'),
                        tr('New text', 'النص الجديد'),
                        (text) async {
                          await send('edit', {'id': id, 'text': text});
                        },
                      );
                    } else if (v == 'delete') {
                      final confirmed = await showDialog<bool>(
                        context: uiContext,
                        builder: (ctx) => AlertDialog(
                          title: Text(tr('Delete message?', 'حذف الرسالة؟')),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(ctx, false),
                              child: Text(tr('Cancel', 'إلغاء')),
                            ),
                            FilledButton(
                              onPressed: () => Navigator.pop(ctx, true),
                              child: Text(tr('Delete', 'حذف')),
                            ),
                          ],
                        ),
                      );
                      if (confirmed == true) await send('delete', {'id': id});
                    }
                  },
                  itemBuilder: (_) => [
                    PopupMenuItem(
                      value: 'reply',
                      child: Text(tr('Reply', 'رد')),
                    ),
                    PopupMenuItem(
                      value: 'pin',
                      child: Text(tr('Toggle pin', 'تثبيت أو إلغاء')),
                    ),
                    PopupMenuItem(
                      value: 'save',
                      child: Text(
                        savedMessages.contains(id)
                            ? tr(
                                'Remove saved message',
                                'إزالة الرسالة المحفوظة',
                              )
                            : tr('Save message', 'حفظ الرسالة'),
                      ),
                    ),
                    if (own)
                      PopupMenuItem(
                        value: 'edit',
                        child: Text(tr('Edit', 'تعديل')),
                      ),
                    if (own)
                      PopupMenuItem(
                        value: 'delete',
                        child: Text(tr('Delete', 'حذف')),
                      ),
                  ],
                ),
              ],
            ),
            if (parent != null)
              Text(
                '↳ ${parent['author']}: ${parent['text']}',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: SelectableText(m['text'] as String),
            ),
            if (findSupportedMediaLink(m['text'] as String) != null)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: OutlinedButton.icon(
                  onPressed: () => openMediaLink(m['text'] as String),
                  icon: const Icon(Icons.play_circle_outline),
                  label: Text(tr('Play music link', 'تشغيل رابط الموسيقى')),
                ),
              ),
            for (final a in (m['attachments'] as List? ?? []))
              if ((a['mime'] as String).startsWith('image/'))
                Image.network(
                  '$endpoint/api/attachments/${a['id']}',
                  height: 160,
                  errorBuilder: (_, __, ___) => Text(a['name'] as String),
                )
              else
                SelectableText(
                  '${a['name']} · $endpoint/api/attachments/${a['id']}',
                ),
            TextButton.icon(
              onPressed: () => send('reaction', {'id': id}),
              icon: Icon(
                actors.contains(actor) ? Icons.favorite : Icons.favorite_border,
                size: 16,
              ),
              label: Text('${actors.length}'),
            ),
          ],
        ),
      ),
    );
  }

  Color parseColor(String value) =>
      Color(0xff000000 | int.parse(value.replaceFirst('#', ''), radix: 16));
  Map<String, dynamic> defaultThemeTokens(bool isLight) => isLight
      ? {
          'background': '#f5f6fb',
          'panel': '#ffffff',
          'bubble': '#e9eaf5',
          'border': '#d8dbe8',
          'shape': 'soft',
          'motion': 'subtle',
        }
      : {
          'background': '#11131b',
          'panel': '#191c27',
          'bubble': '#222633',
          'border': '#2c303e',
          'shape': 'soft',
          'motion': 'subtle',
        };
  Color themeColor(String key, Color fallback) {
    final value = themeTokens[key];
    return value is String && RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(value)
        ? parseColor(value)
        : fallback;
  }

  String get accentHex =>
      '#${(accent.toARGB32() & 0xffffff).toRadixString(16).padLeft(6, '0')}';
  String screenTitle() => switch (screen) {
    'inbox' => tr('Unified Inbox', 'صندوق الوارد'),
    'notifications' => tr('Notifications', 'الإشعارات'),
    'saved' => tr('Saved messages', 'الرسائل المحفوظة'),
    'people' => tr('People', 'الأشخاص'),
    'person' => selectedPerson,
    'music' => tr('Music bot', 'بوت الموسيقى'),
    'advanced' => tr('Advanced tools', 'الأدوات المتقدمة'),
    'market' => tr('Marketplace', 'سوق الإضافات'),
    'studio' => tr('Developer Studio', 'استوديو المطور'),
    'build' => tr('My NEXUS Build', 'بناء NEXUS الخاص بي'),
    _ => 'NEXUS',
  };
  void openMessage(Map<String, dynamic> m) {
    final c = channels.where((c) => c['id'] == m['channel']).firstOrNull;
    if (c == null) return;
    setState(() {
      channel = c['id'] as String;
      community = c['community'] as String;
      screen = 'chat';
      search = '';
    });
  }

  Future<void> extensionEditor(bool bot) async {
    final title = TextEditingController(),
        version = TextEditingController(text: '1.0.0'),
        trigger = TextEditingController(text: '/hello'),
        response = TextEditingController(),
        description = TextEditingController(),
        siteUrl = TextEditingController();
    bool dark = true;
    String selectedAccent = '#8274f5';
    String shape = 'soft', motion = 'subtle';
    bool importing = false;
    String? importError;
    Map<String, dynamic> importedTokens = {};
    final result = await showDialog<Map<String, dynamic>>(
      context: uiContext,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: Text(
            bot
                ? tr('Bot editor', 'محرر البوت')
                : tr('Theme editor', 'محرر المظهر'),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: title,
                  decoration: InputDecoration(labelText: tr('Name', 'الاسم')),
                ),
                TextField(
                  controller: version,
                  decoration: InputDecoration(
                    labelText: tr('Version', 'الإصدار'),
                  ),
                ),
                TextField(
                  controller: description,
                  decoration: InputDecoration(
                    labelText: tr('Description', 'الوصف'),
                  ),
                ),
                if (bot) ...[
                  TextField(
                    controller: trigger,
                    decoration: InputDecoration(
                      labelText: tr('Command', 'الأمر'),
                    ),
                  ),
                  TextField(
                    controller: response,
                    decoration: InputDecoration(
                      labelText: tr('Response', 'الرد'),
                    ),
                  ),
                ] else ...[
                  TextField(
                    controller: siteUrl,
                    keyboardType: TextInputType.url,
                    decoration: InputDecoration(
                      labelText: tr('Website style URL', 'رابط الموقع'),
                      hintText: 'https://example.com',
                      suffixIcon: IconButton(
                        tooltip: tr('Analyze website', 'حلّل الموقع'),
                        onPressed: importing
                            ? null
                            : () async {
                                update(() {
                                  importing = true;
                                  importError = null;
                                });
                                try {
                                  final imported = await transport.importTheme(
                                    siteUrl.text.trim(),
                                  );
                                  update(() {
                                    title.text =
                                        imported['name'] as String? ??
                                        'Imported theme';
                                    description.text =
                                        imported['description'] as String? ??
                                        '';
                                    selectedAccent =
                                        imported['accent'] as String? ??
                                        selectedAccent;
                                    dark = imported['mode'] != 'light';
                                    shape =
                                        imported['shape'] as String? ?? 'soft';
                                    motion =
                                        imported['motion'] as String? ??
                                        'subtle';
                                    importedTokens = imported;
                                  });
                                } catch (e) {
                                  update(() => importError = '$e');
                                } finally {
                                  update(() => importing = false);
                                }
                              },
                        icon: importing
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.auto_awesome),
                      ),
                    ),
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        importError ??
                            tr(
                              'Only public colors and style hints are imported.',
                              'نستورد الألوان وملامح التصميم العامة فقط.',
                            ),
                        style: TextStyle(
                          color: importError == null
                              ? Theme.of(ctx).colorScheme.onSurfaceVariant
                              : Theme.of(ctx).colorScheme.error,
                        ),
                      ),
                    ),
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: Text(tr('Accent color', 'لون الواجهة')),
                    ),
                  ),
                  Wrap(
                    spacing: 4,
                    runSpacing: 4,
                    children: [
                      for (final (english, arabicName, hex)
                          in nexusAccentColors)
                        ChoiceChip(
                          label: Text(tr(english, arabicName)),
                          selected: selectedAccent == hex,
                          selectedColor: parseColor(
                            hex,
                          ).withValues(alpha: 0.25),
                          avatar: Icon(
                            Icons.circle,
                            color: parseColor(hex),
                            size: 18,
                          ),
                          onSelected: (_) => update(() => selectedAccent = hex),
                        ),
                    ],
                  ),
                  SwitchListTile(
                    title: Text(tr('Dark theme', 'مظهر داكن')),
                    value: dark,
                    onChanged: (v) => update(() => dark = v),
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Text(tr('Corner style', 'شكل الزوايا')),
                  ),
                  Wrap(
                    spacing: 4,
                    children: [
                      for (final (label, ar, value) in [
                        ('Square', 'مربّع', 'square'),
                        ('Soft', 'ناعم', 'soft'),
                        ('Round', 'دائري', 'round'),
                      ])
                        ChoiceChip(
                          label: Text(tr(label, ar)),
                          selected: shape == value,
                          onSelected: (_) => update(() => shape = value),
                        ),
                    ],
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Text(tr('Motion', 'الحركة')),
                  ),
                  Wrap(
                    spacing: 4,
                    children: [
                      for (final (label, ar, value) in [
                        ('Off', 'بدون حركة', 'off'),
                        ('Subtle', 'هادئة', 'subtle'),
                        ('Lively', 'حيوية', 'lively'),
                      ])
                        ChoiceChip(
                          label: Text(tr(label, ar)),
                          selected: motion == value,
                          onSelected: (_) => update(() => motion = value),
                        ),
                    ],
                  ),
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: AnimatedContainer(
                      duration: motion == 'off'
                          ? Duration.zero
                          : Duration(
                              milliseconds: motion == 'lively' ? 260 : 150,
                            ),
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: parseColor(
                          importedTokens['panel'] as String? ??
                              defaultThemeTokens(!dark)['panel'] as String,
                        ),
                        borderRadius: BorderRadius.circular(switch (shape) {
                          'square' => 4,
                          'round' => 22,
                          _ => 14,
                        }),
                        border: Border.all(
                          color: parseColor(
                            importedTokens['border'] as String? ??
                                defaultThemeTokens(!dark)['border'] as String,
                          ),
                        ),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            backgroundColor: parseColor(selectedAccent),
                            child: const Icon(
                              Icons.auto_awesome,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              title.text.isEmpty
                                  ? tr('Theme preview', 'معاينة المظهر')
                                  : title.text,
                              style: Theme.of(ctx).textTheme.titleMedium,
                            ),
                          ),
                          FilledButton(
                            onPressed: null,
                            style: FilledButton.styleFrom(
                              backgroundColor: parseColor(selectedAccent),
                            ),
                            child: Text(tr('Open', 'افتح')),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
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
                'name': title.text.trim(),
                'version': version.text.trim(),
                'description': description.text.trim(),
                if (bot) ...{
                  'trigger': trigger.text.trim(),
                  'response': response.text.trim(),
                } else ...{
                  'accent': selectedAccent,
                  'mode': dark ? 'dark' : 'light',
                  'background':
                      importedTokens['background'] ??
                      defaultThemeTokens(!dark)['background'],
                  'panel':
                      importedTokens['panel'] ??
                      defaultThemeTokens(!dark)['panel'],
                  'bubble':
                      importedTokens['bubble'] ??
                      defaultThemeTokens(!dark)['bubble'],
                  'border':
                      importedTokens['border'] ??
                      defaultThemeTokens(!dark)['border'],
                  'shape': shape,
                  'motion': motion,
                },
              }),
              child: Text(tr('Publish', 'نشر')),
            ),
          ],
        ),
      ),
    );
    await Future<void>.delayed(const Duration(milliseconds: 250));
    for (final c in [title, version, trigger, response, description, siteUrl]) {
      c.dispose();
    }
    if (result != null && mounted)
      await send(bot ? 'bot-publish' : 'theme-publish', {'manifest': result});
  }

  Future<void> importBrand() async {
    await prompt(
      tr('Import configuration', 'استيراد الإعدادات'),
      tr('JSON configuration', 'إعدادات JSON'),
      (value) async {
        try {
          final data = jsonDecode(value) as Map;
          final hex = data['accent'] as String;
          if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex) ||
              data['brand'] is! String ||
              !['dark', 'light'].contains(data['theme']) ||
              !['en', 'ar'].contains(data['language'])) {
            throw const FormatException('Invalid configuration');
          }
          final importedTokens = Map<String, dynamic>.from(
            data['themeTokens'] as Map? ?? const {},
          );
          final tokenDefaults = defaultThemeTokens(data['theme'] == 'light');
          for (final key in ['background', 'panel', 'bubble', 'border']) {
            final color = importedTokens[key] ?? tokenDefaults[key];
            if (color is! String ||
                !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(color)) {
              throw const FormatException('Invalid theme color');
            }
            importedTokens[key] = color.toLowerCase();
          }
          final importedShape =
              importedTokens['shape'] ?? tokenDefaults['shape'];
          final importedMotion =
              importedTokens['motion'] ?? tokenDefaults['motion'];
          if (!['square', 'soft', 'round'].contains(importedShape) ||
              !['off', 'subtle', 'lively'].contains(importedMotion)) {
            throw const FormatException('Invalid theme style');
          }
          importedTokens['shape'] = importedShape;
          importedTokens['motion'] = importedMotion;
          setState(() {
            brand = data['brand'] as String;
            accent = parseColor(hex);
            light = data['theme'] == 'light';
            arabic = data['language'] == 'ar';
            themeTokens = importedTokens;
          });
        } catch (e) {
          notice(e);
        }
      },
    );
  }

  Future<void> uploadDrive() async {
    try {
      final file = await (widget.filePicker ?? () => openFile())();
      if (file == null || !mounted) return;
      if (await file.length() > 5 * 1024 * 1024) {
        notice(tr('Choose a file up to 5 MB.', 'اختر ملفاً حتى 5 ميجابايت.'));
        return;
      }
      if (!mounted) return;
      await prompt(
        tr('Drive folder', 'مجلد الملفات'),
        tr('Folder name', 'اسم المجلد'),
        (folder) async {
          final id = await transport.upload(
            file.name,
            fileMime(file),
            await file.readAsBytes(),
          );
          await send('drive-add', {'id': id, 'folder': folder});
        },
      );
    } catch (e) {
      notice(e);
    }
  }

  Widget panel() {
    if (screen == 'advanced') {
      return AdvancedPanel(
        data: advanced,
        messages: messages,
        channels: channels,
        community: community,
        name: name,
        arabic: arabic,
        send: send,
        uploadDrive: uploadDrive,
      );
    }
    final cards = <Widget>[];
    if (screen == 'inbox') {
      final inboxChannels = {
        for (final m in messages)
          for (final c in channels.where((c) => c['id'] == m['channel']))
            c['id'] as String: c['name'] as String,
      };
      final inboxAuthors = {
        for (final m in messages) m['author'] as String,
      }.toList()..sort();
      final query = inboxSearch.text.trim().toLowerCase();
      final filtered =
          messages.where((m) {
            final text = (m['text'] as String? ?? '').toLowerCase();
            final author = m['author'] as String? ?? '';
            final matchesQuery =
                query.isEmpty ||
                text.contains(query) ||
                author.toLowerCase().contains(query);
            return matchesQuery &&
                (inboxChannel.isEmpty || m['channel'] == inboxChannel) &&
                (inboxAuthor.isEmpty || author == inboxAuthor) &&
                (!inboxPinnedOnly || m['pinned'] == true) &&
                (!inboxAttachmentsOnly ||
                    (m['attachments'] as List? ?? const []).isNotEmpty);
          }).toList()..sort(
            (a, b) => (b['time'] as String? ?? '').compareTo(
              a['time'] as String? ?? '',
            ),
          );
      cards.add(
        Text(tr('Recent workspace activity', 'آخر نشاط في مساحة العمل')),
      );
      cards.add(
        TextField(
          controller: inboxSearch,
          decoration: InputDecoration(
            prefixIcon: const Icon(Icons.search),
            hintText: tr(
              'Search messages and people',
              'ابحث في الرسائل والأشخاص',
            ),
            suffixIcon: inboxSearch.text.isEmpty
                ? null
                : IconButton(
                    tooltip: tr('Clear search', 'مسح البحث'),
                    onPressed: () => setState(inboxSearch.clear),
                    icon: const Icon(Icons.close),
                  ),
          ),
          onChanged: (_) => setState(() {}),
        ),
      );
      cards.add(
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            DropdownButton<String>(
              value: inboxChannel,
              hint: Text(tr('All channels', 'كل القنوات')),
              items: [
                DropdownMenuItem(
                  value: '',
                  child: Text(tr('All channels', 'كل القنوات')),
                ),
                for (final entry in inboxChannels.entries)
                  DropdownMenuItem(
                    value: entry.key,
                    child: Text('#${entry.value}'),
                  ),
              ],
              onChanged: (value) => setState(() => inboxChannel = value ?? ''),
            ),
            DropdownButton<String>(
              value: inboxAuthor,
              hint: Text(tr('All authors', 'كل الكتّاب')),
              items: [
                DropdownMenuItem(
                  value: '',
                  child: Text(tr('All authors', 'كل الكتّاب')),
                ),
                for (final author in inboxAuthors)
                  DropdownMenuItem(value: author, child: Text(author)),
              ],
              onChanged: (value) => setState(() => inboxAuthor = value ?? ''),
            ),
            FilterChip(
              label: Text(tr('Pinned', 'مثبتة')),
              selected: inboxPinnedOnly,
              onSelected: (value) => setState(() => inboxPinnedOnly = value),
            ),
            FilterChip(
              label: Text(tr('Attachments', 'مرفقات')),
              selected: inboxAttachmentsOnly,
              onSelected: (value) =>
                  setState(() => inboxAttachmentsOnly = value),
            ),
          ],
        ),
      );
      if (filtered.isEmpty) {
        cards.add(
          Text(
            tr(
              'No messages match these filters.',
              'لا توجد رسائل تطابق عوامل التصفية.',
            ),
          ),
        );
      }
      for (final m in filtered) {
        final c = channels.where((c) => c['id'] == m['channel']).firstOrNull;
        if (c != null)
          cards.add(
            Card(
              child: ListTile(
                title: Text(m['author'] as String),
                subtitle: Text('#${c['name']} · ${m['text']}'),
                onTap: () => openMessage(m),
              ),
            ),
          );
      }
    } else if (screen == 'music') {
      final queue = rows(sharedMusic['queue']);
      cards.add(Text(tr('Shared queue', 'قائمة التشغيل المشتركة')));
      cards.add(
        OutlinedButton(
          onPressed: toggleListening,
          child: Text(
            listening
                ? tr('Stop listening', 'إيقاف الاستماع')
                : tr('Enable listening', 'تفعيل الاستماع'),
          ),
        ),
      );
      if (queue.isEmpty) {
        cards.add(Text(tr('No tracks queued.', 'لا توجد مقاطع في القائمة.')));
      } else {
        cards.add(
          Wrap(
            spacing: 8,
            children: [
              FilledButton(
                onPressed: () => send(
                  sharedMusic['playing'] == true ? 'music-pause' : 'music-play',
                ),
                child: Text(
                  sharedMusic['playing'] == true
                      ? tr('Pause', 'إيقاف مؤقت')
                      : tr('Play', 'تشغيل'),
                ),
              ),
              OutlinedButton(
                onPressed: () => send('music-next'),
                child: Text(tr('Next', 'التالي')),
              ),
            ],
          ),
        );
        for (var i = 0; i < queue.length; i++) {
          final index = i;
          cards.add(
            Card(
              child: ListTile(
                title: Text(queue[i]['name'] as String),
                trailing: IconButton(
                  tooltip: tr('Remove', 'إزالة'),
                  icon: const Icon(Icons.close),
                  onPressed: () => send('music-remove', {'index': index}),
                ),
              ),
            ),
          );
        }
      }
      cards.add(Text(tr('Workspace audio', 'صوتيات مساحة العمل')));
      for (final message in messages) {
        for (final attachment in rows(message['attachments'])) {
          if (!(attachment['mime'] as String? ?? '').startsWith('audio/'))
            continue;
          cards.add(
            Card(
              child: ListTile(
                title: Text(attachment['name'] as String),
                trailing: IconButton(
                  tooltip: tr('Add to shared queue', 'إضافة للقائمة المشتركة'),
                  icon: const Icon(Icons.playlist_add),
                  onPressed: () => send('music-add', {'id': attachment['id']}),
                ),
              ),
            ),
          );
        }
      }
    } else if (screen == 'people') {
      cards.add(
        TextField(
          controller: peopleSearch,
          decoration: InputDecoration(
            labelText: tr('Search people', 'البحث عن أشخاص'),
            prefixIcon: const Icon(Icons.search),
          ),
          onChanged: (_) => setState(() {}),
        ),
      );
      final names = messages.map((m) => m['author'] as String).toSet().toList()
        ..sort((a, b) {
          final favoriteOrder = (favoritePeople.contains(b) ? 1 : 0).compareTo(
            favoritePeople.contains(a) ? 1 : 0,
          );
          return favoriteOrder != 0 ? favoriteOrder : a.compareTo(b);
        });
      final matches = names.where(
        (n) => n.toLowerCase().contains(peopleSearch.text.trim().toLowerCase()),
      );
      if (matches.isEmpty)
        cards.add(Text(tr('No matching people.', 'لا يوجد أشخاص مطابقون.')));
      for (final person in matches) {
        cards.add(
          Card(
            child: ListTile(
              title: Text(person),
              onTap: () => setState(() {
                selectedPerson = person;
                screen = 'person';
              }),
              trailing: IconButton(
                tooltip: favoritePeople.contains(person)
                    ? tr('Remove favorite', 'إزالة من المفضلة')
                    : tr('Favorite', 'إضافة للمفضلة'),
                icon: Icon(
                  favoritePeople.contains(person)
                      ? Icons.star
                      : Icons.star_border,
                ),
                onPressed: () => setState(() {
                  if (!favoritePeople.remove(person))
                    favoritePeople.add(person);
                }),
              ),
            ),
          ),
        );
      }
    } else if (screen == 'person') {
      cards.add(
        TextButton(
          onPressed: () => setState(() => screen = 'people'),
          child: Text(tr('People', 'الأشخاص')),
        ),
      );
      for (final m in messages.reversed.where(
        (m) => m['author'] == selectedPerson,
      )) {
        cards.add(
          Card(
            child: ListTile(
              title: Text(m['text'] as String),
              onTap: () => openMessage(m),
            ),
          ),
        );
      }
    } else if (screen == 'saved') {
      if (savedMessages.isEmpty)
        cards.add(
          Text(tr('No saved messages yet.', 'لا توجد رسائل محفوظة بعد.')),
        );
      for (final id in savedMessages.toList().reversed) {
        final m = messages.where((m) => m['id'] == id).firstOrNull;
        if (m == null) continue;
        cards.add(
          Card(
            child: ListTile(
              title: Text(m['author'] as String),
              subtitle: Text(m['text'] as String),
              onTap: () => openMessage(m),
              trailing: IconButton(
                tooltip: tr('Remove saved message', 'إزالة الرسالة المحفوظة'),
                icon: const Icon(Icons.bookmark_remove),
                onPressed: () => setState(() => savedMessages.remove(id)),
              ),
            ),
          ),
        );
      }
    } else if (screen == 'notifications') {
      cards.add(
        TextButton(
          onPressed: () => setState(notifications.clear),
          child: Text(tr('Clear notifications', 'مسح الإشعارات')),
        ),
      );
      if (notifications.isEmpty)
        cards.add(Text(tr('No notifications', 'لا توجد إشعارات')));
      for (final id in notifications) {
        final m = messages.where((m) => m['id'] == id).firstOrNull;
        if (m != null)
          cards.add(
            Card(
              child: ListTile(
                title: Text(m['author'] as String),
                subtitle: Text(m['text'] as String),
                onTap: () {
                  setState(() => notifications.remove(id));
                  openMessage(m);
                },
              ),
            ),
          );
      }
    } else if (screen == 'market') {
      for (final theme in themes) {
        final id = theme['id'] as String;
        cards.add(
          Card(
            child: ListTile(
              title: Text(theme['name'] as String),
              subtitle: Text('v${theme['version']} · ${theme['description']}'),
              trailing: Wrap(
                children: [
                  TextButton(
                    onPressed: () => setState(() {
                      if (localThemes.contains(id)) {
                        accent = parseColor(theme['accent'] as String);
                        light = theme['mode'] == 'light';
                        themeTokens = {...defaultThemeTokens(light), ...theme};
                      } else {
                        localThemes.add(id);
                      }
                    }),
                    child: Text(
                      localThemes.contains(id)
                          ? tr('Apply', 'تطبيق')
                          : tr('Install', 'تثبيت'),
                    ),
                  ),
                  if (localThemes.contains(id))
                    IconButton(
                      tooltip: tr('Remove', 'إزالة'),
                      onPressed: () => setState(() => localThemes.remove(id)),
                      icon: const Icon(Icons.close),
                    ),
                ],
              ),
            ),
          ),
        );
      }
      for (final bot in bots) {
        final id = bot['id'] as String, installed = installedBots.contains(id);
        cards.add(
          Card(
            child: ListTile(
              title: Text(bot['name'] as String),
              subtitle: Text('${bot['trigger']} · v${bot['version']}'),
              trailing: TextButton(
                onPressed: () =>
                    send(installed ? 'bot-remove' : 'bot-install', {'id': id}),
                child: Text(
                  installed ? tr('Remove', 'إزالة') : tr('Install', 'تثبيت'),
                ),
              ),
            ),
          ),
        );
      }
      cards.add(
        Wrap(
          spacing: 8,
          children: [
            FilledButton(
              onPressed: () => extensionEditor(false),
              child: Text(tr('Create theme', 'إنشاء مظهر')),
            ),
            FilledButton(
              onPressed: () => extensionEditor(true),
              child: Text(tr('Create bot', 'إنشاء بوت')),
            ),
          ],
        ),
      );
    } else if (screen == 'studio') {
      cards.addAll([
        ListTile(
          title: Text(tr('Theme editor', 'محرر المظهر')),
          leading: const Icon(Icons.palette),
          onTap: () => extensionEditor(false),
        ),
        ListTile(
          title: Text(tr('Bot editor', 'محرر البوت')),
          leading: const Icon(Icons.smart_toy),
          onTap: () => extensionEditor(true),
        ),
        ListTile(
          title: Text(tr('Marketplace', 'سوق الإضافات')),
          leading: const Icon(Icons.extension),
          onTap: () => setState(() => screen = 'market'),
        ),
        ListTile(
          title: Text(tr('My NEXUS Build', 'بناء NEXUS الخاص بي')),
          onTap: () => setState(() => screen = 'build'),
        ),
      ]);
    } else if (screen == 'build') {
      cards.addAll([
        ListTile(
          title: Text(brand),
          subtitle: Text(tr('Workspace name', 'اسم مساحة العمل')),
          onTap: () => prompt(
            tr('Workspace name', 'اسم مساحة العمل'),
            tr('Name', 'الاسم'),
            (v) async => setState(() => brand = v),
          ),
        ),
        SwitchListTile(
          title: Text(tr('Light theme', 'المظهر الفاتح')),
          value: light,
          onChanged: (v) => setState(() {
            light = v;
            themeTokens = defaultThemeTokens(v);
          }),
        ),
        SwitchListTile(
          title: const Text('العربية'),
          value: arabic,
          onChanged: (v) => setState(() => arabic = v),
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(tr('Accent color', 'لون الواجهة')),
          ),
        ),
        Wrap(
          spacing: 4,
          runSpacing: 4,
          children: [
            for (final (english, arabicName, hex) in nexusAccentColors)
              ChoiceChip(
                label: Text(tr(english, arabicName)),
                selected: accent == parseColor(hex),
                selectedColor: parseColor(hex).withValues(alpha: 0.25),
                avatar: Icon(Icons.circle, color: parseColor(hex), size: 18),
                onSelected: (_) => setState(() => accent = parseColor(hex)),
              ),
          ],
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(tr('Corner style', 'شكل الزوايا')),
          ),
        ),
        Wrap(
          spacing: 4,
          children: [
            for (final (en, ar, value) in [
              ('Square', 'مربّع', 'square'),
              ('Soft', 'ناعم', 'soft'),
              ('Round', 'دائري', 'round'),
            ])
              ChoiceChip(
                label: Text(tr(en, ar)),
                selected: (themeTokens['shape'] ?? 'soft') == value,
                onSelected: (_) => setState(() {
                  themeTokens = {
                    ...defaultThemeTokens(light),
                    ...themeTokens,
                    'shape': value,
                  };
                }),
              ),
          ],
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(tr('Motion', 'الحركة')),
          ),
        ),
        Wrap(
          spacing: 4,
          children: [
            for (final (en, ar, value) in [
              ('Off', 'بدون حركة', 'off'),
              ('Subtle', 'هادئة', 'subtle'),
              ('Lively', 'حيوية', 'lively'),
            ])
              ChoiceChip(
                label: Text(tr(en, ar)),
                selected: (themeTokens['motion'] ?? 'subtle') == value,
                onSelected: (_) => setState(() {
                  themeTokens = {
                    ...defaultThemeTokens(light),
                    ...themeTokens,
                    'motion': value,
                  };
                }),
              ),
          ],
        ),
        Wrap(
          spacing: 8,
          children: [
            FilledButton(
              onPressed: () async {
                await Clipboard.setData(
                  ClipboardData(
                    text: jsonEncode({
                      'brand': brand,
                      'accent': accentHex,
                      'theme': light ? 'light' : 'dark',
                      'language': arabic ? 'ar' : 'en',
                      'themeTokens': {
                        ...defaultThemeTokens(light),
                        ...themeTokens,
                      },
                    }),
                  ),
                );
                if (mounted)
                  notice(tr('Configuration copied', 'تم نسخ الإعدادات'));
              },
              child: Text(tr('Copy configuration', 'نسخ الإعدادات')),
            ),
            OutlinedButton(
              onPressed: importBrand,
              child: Text(tr('Import configuration', 'استيراد الإعدادات')),
            ),
          ],
        ),
      ]);
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          screenTitle(),
          style: Theme.of(uiContext).textTheme.headlineMedium,
        ),
        const SizedBox(height: 16),
        ...cards,
      ],
    );
  }

  String fileMime(XFile file) {
    if (file.mimeType?.isNotEmpty ?? false) return file.mimeType!;
    final ext = file.name.toLowerCase().split('.').last;
    return {
          'png': 'image/png',
          'jpg': 'image/jpeg',
          'jpeg': 'image/jpeg',
          'gif': 'image/gif',
          'webp': 'image/webp',
          'mp3': 'audio/mpeg',
          'wav': 'audio/wav',
          'ogg': 'audio/ogg',
          'mp4': 'video/mp4',
          'webm': 'video/webm',
          'txt': 'text/plain',
          'pdf': 'application/pdf',
        }[ext] ??
        'application/octet-stream';
  }

  Future<void> openMediaLink(String text) async {
    final uri = findSupportedMediaLink(text);
    if (uri == null) return;
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        notice(
          tr('Could not open this music link.', 'تعذر فتح رابط الموسيقى.'),
        );
      }
    } catch (error) {
      notice(error);
    }
  }

  Future<void> pickAttachment() async {
    try {
      final file = await (widget.filePicker ?? () => openFile())();
      if (file == null) return;
      if (await file.length() > 5 * 1024 * 1024) {
        notice(tr('Choose a file up to 5 MB.', 'اختر ملفاً حتى 5 ميجابايت.'));
        return;
      }
      if (mounted) setState(() => pendingFile = file);
    } catch (e) {
      notice(e);
    }
  }

  Future<void> submit() async {
    final text = composer.text.trim();
    final file = pendingFile;
    if (submitting || (text.isEmpty && file == null)) return;
    if (file == null &&
        RegExp(r'^/music(?:\s|$)', caseSensitive: false).hasMatch(text)) {
      final command = text.toLowerCase().split(RegExp(r'\s+'));
      if (command.length == 2 &&
          ['play', 'pause', 'next'].contains(command[1])) {
        await send('music-${command[1]}');
      }
      composer.clear();
      if (mounted) setState(() => screen = 'music');
      return;
    }
    setState(() => submitting = true);
    try {
      final ids = <String>[];
      if (file != null) {
        ids.add(
          await transport.upload(
            file.name,
            fileMime(file),
            await file.readAsBytes(),
          ),
        );
      }
      if (await send('message', {'text': text, 'attachments': ids}) &&
          mounted) {
        composer.clear();
        setState(() => pendingFile = null);
      }
    } catch (e) {
      notice(e);
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final selected = channels.where((c) => c['id'] == channel).firstOrNull;
    final visible = messages
        .where(
          (m) =>
              m['channel'] == channel &&
              (m['text'] as String).toLowerCase().contains(
                search.toLowerCase(),
              ),
        )
        .toList();
    final wide = MediaQuery.sizeOf(context).width >= 800;
    return MaterialApp(
      title: 'NEXUS',
      theme: ThemeData(
        colorScheme:
            ColorScheme.fromSeed(
              seedColor: accent,
              brightness: light ? Brightness.light : Brightness.dark,
            ).copyWith(
              surface: themeColor(
                'background',
                light ? const Color(0xfff5f6fb) : const Color(0xff11131b),
              ),
              surfaceContainer: themeColor(
                'panel',
                light ? Colors.white : const Color(0xff191c27),
              ),
              surfaceContainerHigh: themeColor(
                'bubble',
                light ? const Color(0xffe9eaf5) : const Color(0xff222633),
              ),
              outline: themeColor(
                'border',
                light ? const Color(0xffd8dbe8) : const Color(0xff2c303e),
              ),
            ),
        cardTheme: CardThemeData(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(switch (themeTokens['shape']) {
              'square' => 2,
              'round' => 24,
              _ => 14,
            }),
          ),
        ),
        useMaterial3: true,
      ),
      home: Builder(
        builder: (innerContext) {
          uiContext = innerContext;
          return Directionality(
            textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
            child: Scaffold(
              appBar: AppBar(
                title: Text(
                  screen == 'chat'
                      ? '# ${selected?['name'] ?? brand}'
                      : screenTitle(),
                ),
                actions: [
                  if (screen != 'chat')
                    IconButton(
                      tooltip: tr('Chat', 'الدردشة'),
                      onPressed: () => setState(() => screen = 'chat'),
                      icon: const Icon(Icons.chat),
                    ),
                  if (screen == 'chat') ...[
                    IconButton(
                      icon: const Icon(Icons.call),
                      tooltip: tr('Voice call', 'مكالمة صوتية'),
                      onPressed: connected ? () => joinCall(false) : null,
                    ),
                    IconButton(
                      icon: const Icon(Icons.videocam),
                      tooltip: tr('Video call', 'مكالمة مرئية'),
                      onPressed: connected ? () => joinCall(true) : null,
                    ),
                    IconButton(
                      icon: const Icon(Icons.search),
                      onPressed: () => prompt(
                        tr('Search', 'بحث'),
                        tr('Text', 'النص'),
                        (v) async {
                          setState(() => search = v);
                        },
                      ),
                    ),
                    if (search.isNotEmpty)
                      IconButton(
                        icon: const Icon(Icons.clear),
                        onPressed: () => setState(() => search = ''),
                      ),
                    IconButton(
                      icon: const Icon(Icons.refresh),
                      onPressed: refresh,
                    ),
                  ],
                ],
              ),
              drawer: wide ? null : Drawer(child: navigation()),
              body: Stack(
                children: [
                  Positioned.fill(
                    child: CustomPaint(painter: NexusBackdrop(light: light)),
                  ),
                  Row(
                    children: [
                      if (wide) SizedBox(width: 250, child: navigation()),
                      Expanded(
                        child: screen != 'chat'
                            ? panel()
                            : Column(
                                children: [
                                  if (!connected)
                                    MaterialBanner(
                                      content: Text(
                                        tr(
                                          'Connecting to workspace',
                                          'جارٍ الاتصال بمساحة العمل',
                                        ),
                                      ),
                                      actions: [
                                        TextButton(
                                          onPressed: refresh,
                                          child: Text(
                                            tr('Retry', 'إعادة المحاولة'),
                                          ),
                                        ),
                                      ],
                                    ),
                                  Expanded(
                                    child: ListView.builder(
                                      reverse: true,
                                      itemCount: visible.length,
                                      itemBuilder: (_, i) => messageView(
                                        visible[visible.length - 1 - i],
                                      ),
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.all(12),
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        if (pendingFile != null)
                                          ListTile(
                                            dense: true,
                                            title: Text(pendingFile!.name),
                                            trailing: IconButton(
                                              tooltip: tr('Remove', 'إزالة'),
                                              onPressed: () => setState(
                                                () => pendingFile = null,
                                              ),
                                              icon: const Icon(Icons.close),
                                            ),
                                          ),
                                        Row(
                                          children: [
                                            IconButton(
                                              tooltip: tr(
                                                'Attach file',
                                                'إرفاق ملف',
                                              ),
                                              onPressed:
                                                  connected && !submitting
                                                  ? pickAttachment
                                                  : null,
                                              icon: const Icon(
                                                Icons.attach_file,
                                              ),
                                            ),
                                            Expanded(
                                              child: TextField(
                                                controller: composer,
                                                maxLength: 4000,
                                                minLines: 1,
                                                maxLines: 4,
                                                decoration: InputDecoration(
                                                  hintText: tr(
                                                    'Write a message',
                                                    'اكتب رسالة',
                                                  ),
                                                  counterText: '',
                                                  border:
                                                      const OutlineInputBorder(),
                                                ),
                                                onSubmitted: (_) => submit(),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            IconButton.filled(
                                              onPressed:
                                                  connected && !submitting
                                                  ? submit
                                                  : null,
                                              icon: const Icon(Icons.send),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
