import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'call_session.dart';
import 'transport_base.dart';

class CallPage extends StatefulWidget {
  final WorkspaceTransport transport;
  final String room;
  final bool video;
  final bool arabic;
  const CallPage({
    super.key,
    required this.transport,
    required this.room,
    required this.video,
    this.arabic = false,
  });
  @override
  State<CallPage> createState() => _CallPageState();
}

class _CallPageState extends State<CallPage> {
  late final CallSession session;
  String tr(String en, String ar) => widget.arabic ? ar : en;
  @override
  void initState() {
    super.initState();
    session = CallSession(widget.transport, widget.room);
    session.addListener(changed);
    session.start(widget.video);
  }

  void changed() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    session.removeListener(changed);
    session.dispose();
    super.dispose();
  }

  Future<void> share() async {
    final desktop =
        !kIsWeb &&
        [
          TargetPlatform.windows,
          TargetPlatform.linux,
          TargetPlatform.macOS,
        ].contains(defaultTargetPlatform);
    if (session.screen != null || !desktop) {
      await session.share();
      return;
    }
    try {
      final sources = await desktopCapturer.getSources(
        types: [SourceType.Screen, SourceType.Window],
      );
      if (!mounted) return;
      final source = await showDialog<DesktopCapturerSource>(
        context: context,
        builder: (ctx) => SimpleDialog(
          title: Text(tr('Choose a screen or window', 'اختر شاشة أو نافذة')),
          children: [
            for (final item in sources)
              SimpleDialogOption(
                onPressed: () => Navigator.pop(ctx, item),
                child: Text(item.name),
              ),
          ],
        ),
      );
      if (source != null) await session.share(source.id);
    } catch (e) {
      session.fail(e);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(tr('NEXUS Call', 'مكالمة NEXUS'))),
    body: Column(
      children: [
        if (session.error != null)
          Padding(
            padding: const EdgeInsets.all(12),
            child: Text(session.error!),
          ),
        if (!session.ready && session.error == null)
          const LinearProgressIndicator(),
        Expanded(
          child: GridView.count(
            crossAxisCount: MediaQuery.sizeOf(context).width >= 700 ? 3 : 2,
            children: [
              if (session.ready)
                Card(
                  child: Column(
                    children: [
                      Expanded(
                        child: RTCVideoView(
                          session.localRenderer,
                          mirror: session.screen == null,
                        ),
                      ),
                      Text(tr('You', 'أنت')),
                    ],
                  ),
                ),
              for (final entry in session.remote.entries)
                Card(
                  child: Column(
                    children: [
                      Expanded(child: RTCVideoView(entry.value)),
                      Text(
                        '${tr('Participant', 'مشارك')} ${entry.key.substring(0, 4)}',
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        SafeArea(
          child: Wrap(
            spacing: 8,
            children: [
              IconButton.filledTonal(
                tooltip: session.muted
                    ? tr('Unmute', 'إلغاء الكتم')
                    : tr('Mute', 'كتم'),
                onPressed: session.ready ? session.toggleMute : null,
                icon: Icon(session.muted ? Icons.mic_off : Icons.mic),
              ),
              IconButton.filledTonal(
                tooltip: tr('Camera', 'الكاميرا'),
                onPressed: session.ready ? session.toggleCamera : null,
                icon: Icon(
                  session.cameraOn ? Icons.videocam : Icons.videocam_off,
                ),
              ),
              IconButton.filledTonal(
                tooltip: tr('Share screen', 'مشاركة الشاشة'),
                onPressed: session.ready ? share : null,
                icon: const Icon(Icons.screen_share),
              ),
              IconButton.filled(
                tooltip: tr('Leave call', 'إنهاء المكالمة'),
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.call_end),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}
