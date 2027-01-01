import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:file_selector/file_selector.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_client/main.dart';
import 'package:nexus_client/transport_base.dart';

class FakeWorkspace implements WorkspaceTransport {
  final List<Map<String, dynamic>> messages = [];
  Map<String, dynamic>? lastCommand;
  String? importedThemeUrl;
  int revision = 0;
  Map<String, dynamic> snapshot() => {
    'revision': revision,
    'data': {
      'communities': [
        {'id': 'home', 'name': 'Studio'},
      ],
      'channels': [
        {
          'id': 'general',
          'community': 'home',
          'name': 'general',
          'kind': 'text',
        },
      ],
      'messages': messages,
      'reactions': <String, dynamic>{},
      'themes': [
        {
          'id': 'dusk',
          'name': 'Dusk',
          'version': '1.0.0',
          'description': 'Violet',
          'accent': '#8274f5',
          'mode': 'dark',
        },
      ],
      'bots': <dynamic>[],
      'installedBots': <String>[],
    },
  };
  @override
  Future<Map<String, dynamic>> getWorkspace() async => snapshot();
  @override
  Future<String> upload(String name, String mime, List<int> bytes) async =>
      'attachment-1';
  @override
  Future<Map<String, dynamic>> importTheme(String url) async {
    importedThemeUrl = url;
    return {
      'name': 'Imported theme',
      'version': '1.0.0',
      'description': 'Imported from example.com',
      'accent': '#3159cc',
      'mode': 'dark',
      'background': '#101522',
      'panel': '#171e2e',
      'bubble': '#232c41',
      'border': '#35405b',
      'shape': 'round',
      'motion': 'subtle',
    };
  }

  @override
  Future<Map<String, dynamic>> call(
    String action,
    Map<String, dynamic> body,
  ) async => {};
  @override
  Stream<Map<String, dynamic>> callEvents(String peer) => const Stream.empty();
  @override
  Future<Map<String, dynamic>> send(Map<String, dynamic> command) async {
    lastCommand = command;
    if (command['type'] == 'message') {
      messages.add({
        'id': 'm${++revision}',
        'channel': command['channel'],
        'author': 'Guest',
        'authorId': command['actor'],
        'text': command['text'],
      });
    }
    return snapshot();
  }

  @override
  void listen(void Function() changed, void Function() disconnected) {}
  @override
  void close() {}
}

void main() {
  test('music links are limited to supported Spotify and YouTube URLs', () {
    expect(
      findSupportedMediaLink('https://youtu.be/dQw4w9WgXcQ')?.host,
      'youtu.be',
    );
    expect(
      findSupportedMediaLink(
        'https://open.spotify.com/intl-en/track/1234567890123456789012',
      )?.host,
      'open.spotify.com',
    );
    expect(
      findSupportedMediaLink('https://spotify.link/abc123')?.host,
      'spotify.link',
    );
    expect(
      findSupportedMediaLink(
        'https://youtube.com.attacker.example/watch?v=dQw4w9WgXcQ',
      ),
      isNull,
    );
    expect(findSupportedMediaLink('hello, no music link here'), isNull);
  });

  testWidgets('music messages offer a one-tap platform player link', (
    tester,
  ) async {
    final workspace = FakeWorkspace();
    workspace.messages.add({
      'id': 'music-1',
      'channel': 'general',
      'author': 'Maya',
      'text': 'https://open.spotify.com/track/1234567890123456789012',
    });
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    expect(find.text('Play music link'), findsOneWidget);
  });

  testWidgets('people can be searched and favorited', (tester) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final workspace = FakeWorkspace();
    workspace.messages.add({
      'id': 'p1',
      'channel': 'general',
      'author': 'Maya',
      'text': 'Hello',
    });
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('People'));
    await tester.tap(find.text('People'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Maya');
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.star_border));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.star), findsOneWidget);
    await tester.tap(find.widgetWithText(ListTile, 'Maya'));
    await tester.pumpAndSettle();
    expect(find.text('Hello'), findsOneWidget);
  });
  testWidgets('messages can be saved and removed from the saved view', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final workspace = FakeWorkspace();
    workspace.messages.add({
      'id': 'saved-1',
      'channel': 'general',
      'author': 'Maya',
      'text': 'Keep this message',
    });
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(PopupMenuButton<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save message'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Saved messages'));
    await tester.tap(find.text('Saved messages'));
    await tester.pumpAndSettle();
    expect(find.text('Keep this message'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.bookmark_remove));
    await tester.pumpAndSettle();
    expect(find.text('No saved messages yet.'), findsOneWidget);
  });
  testWidgets('workspace sends a message and opens settings', (tester) async {
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final workspace = FakeWorkspace();
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Hello from Flutter');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(find.text('Hello from Flutter'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.menu));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Settings'),
      250,
      scrollable: find.descendant(
        of: find.byType(Drawer),
        matching: find.byType(Scrollable),
      ),
    );
    await tester.tap(find.text('Settings'));
    await tester.pumpAndSettle();
    expect(find.text('Server URL'), findsOneWidget);
    expect(find.text('Accent color'), findsOneWidget);
    final rose = find.widgetWithText(ChoiceChip, 'Rose');
    await tester.tap(rose);
    await tester.pumpAndSettle();
    expect(tester.widget<ChoiceChip>(rose).selected, isTrue);
  });
  testWidgets('attachment is uploaded and included in the message', (
    tester,
  ) async {
    final workspace = FakeWorkspace();
    await tester.pumpWidget(
      NexusApp(
        transportFactory: (_) => workspace,
        filePicker: () async => XFile.fromData(
          Uint8List.fromList([1, 2, 3]),
          name: 'notes.txt',
          path: 'notes.txt',
          length: 3,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.attach_file));
    await tester.pumpAndSettle();
    expect(find.text('notes.txt'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(workspace.lastCommand?['attachments'], ['attachment-1']);
  });
  testWidgets('marketplace themes can be installed and applied', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(NexusApp(transportFactory: (_) => FakeWorkspace()));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Marketplace'));
    await tester.tap(find.text('Marketplace'));
    await tester.pumpAndSettle();
    expect(find.text('Dusk'), findsOneWidget);
    await tester.tap(find.text('Install'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(find.text('Apply'), findsOneWidget);
  });

  testWidgets('theme editor imports and publishes website style tokens', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final workspace = FakeWorkspace();
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Developer Studio'));
    await tester.tap(find.text('Developer Studio'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Theme editor'));
    await tester.pumpAndSettle();
    final urlField = find.byWidgetPredicate(
      (widget) =>
          widget is TextField &&
          widget.decoration?.labelText == 'Website style URL',
    );
    await tester.enterText(urlField, 'https://example.com/design');
    await tester.tap(find.byIcon(Icons.auto_awesome).first);
    await tester.pumpAndSettle();
    expect(workspace.importedThemeUrl, 'https://example.com/design');
    await tester.tap(find.text('Publish'));
    await tester.pumpAndSettle();
    final manifest = workspace.lastCommand?['manifest'] as Map?;
    expect(workspace.lastCommand?['type'], 'theme-publish');
    expect(manifest?['background'], '#101522');
    expect(manifest?['shape'], 'round');
  });

  testWidgets('mobile advanced tools open events, Drive and mini apps', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(NexusApp(transportFactory: (_) => FakeWorkspace()));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Advanced tools'));
    await tester.tap(find.text('Advanced tools'));
    await tester.pumpAndSettle();
    expect(find.text('Moments'), findsOneWidget);
    expect(find.text('Events'), findsOneWidget);
    expect(find.text('NEXUS Drive'), findsOneWidget);
    await tester.tap(find.text('Events'));
    await tester.pumpAndSettle();
    expect(find.text('New event'), findsOneWidget);
    await tester.tap(find.text('Back'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Mini apps'));
    await tester.pumpAndSettle();
    expect(find.text('Build mini app'), findsOneWidget);
  });

  testWidgets('mobile inbox combines message search with smart filters', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1100, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final workspace = FakeWorkspace();
    workspace.messages.addAll([
      {
        'id': 'm1',
        'channel': 'general',
        'author': 'Maya',
        'text': 'Budget review tomorrow',
        'time': '2026-12-31T10:00:00.000Z',
        'pinned': true,
        'attachments': [
          {'id': 'a1', 'name': 'budget.pdf', 'mime': 'application/pdf'},
        ],
      },
      {
        'id': 'm2',
        'channel': 'general',
        'author': 'Sam',
        'text': 'Lunch plans',
        'time': '2026-12-31T11:00:00.000Z',
      },
    ]);
    await tester.pumpWidget(NexusApp(transportFactory: (_) => workspace));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Unified Inbox'));
    await tester.tap(find.text('Unified Inbox'));
    await tester.pumpAndSettle();
    expect(find.text('Maya'), findsOneWidget);
    expect(find.text('Sam'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'budget');
    await tester.pumpAndSettle();
    expect(find.text('Maya'), findsOneWidget);
    expect(find.text('Sam'), findsNothing);
    await tester.tap(find.text('Pinned'));
    await tester.pumpAndSettle();
    expect(find.text('Maya'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'no match');
    await tester.pumpAndSettle();
    expect(find.text('No messages match these filters.'), findsOneWidget);
  });
}
