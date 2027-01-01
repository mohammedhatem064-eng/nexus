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
  final String displayName;
  final String? avatarUrl;
  const CallPage({
    super.key,
    required this.transport,
    required this.room,
    required this.video,
    this.arabic = false,
    this.displayName = 'Guest',
    this.avatarUrl,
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
    session.start(
      widget.video,
      displayName: widget.displayName,
      avatarUrl: widget.avatarUrl,
    );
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
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final wide = MediaQuery.sizeOf(context).width >= 700;
    final participants = <Widget>[];
    if (session.ready) {
      participants.add(
        _CallTile(
          label: widget.displayName,
          avatarUrl: widget.avatarUrl,
          active: session.localSpeaking,
          renderer: session.localRenderer,
          video: session.cameraOn || session.screen != null,
          mirror: session.screen == null,
          micOn: !session.muted,
          hue: 266,
        ),
      );
    }
    var index = 0;
    for (final entry in session.remote.entries) {
      final hasVideo =
          entry.value.srcObject?.getVideoTracks().any(
            (track) => track.enabled,
          ) ??
          false;
      final micOn =
          entry.value.srcObject?.getAudioTracks().any(
            (track) => track.enabled,
          ) ??
          true;
      participants.add(
        _CallTile(
          label: session.remoteNames[entry.key] ??
              '${tr('Participant', 'مشارك')} ${++index}',
          avatarUrl: session.remoteAvatars[entry.key],
          active: session.speakingPeers.contains(entry.key),
          renderer: entry.value,
          video: hasVideo,
          micOn: micOn,
          hue:
              (entry.key.codeUnits.fold<int>(0, (sum, code) => sum + code)) %
              360,
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(tr('NEXUS Call', 'مكالمة NEXUS')),
        actions: [
          Padding(
            padding: const EdgeInsetsDirectional.only(end: 16),
            child: Chip(
              avatar: Icon(
                Icons.circle,
                size: 10,
                color: session.ready ? colors.tertiary : colors.outline,
              ),
              label: Text(
                session.ready
                    ? tr('Connected', 'متصل')
                    : tr('Connecting', 'جارٍ الاتصال'),
              ),
              visualDensity: VisualDensity.compact,
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          if (session.error != null)
            Padding(
              padding: const EdgeInsets.all(12),
              child: Text(
                session.error!,
                style: TextStyle(color: colors.error),
              ),
            ),
          if (!session.ready && session.error == null)
            const LinearProgressIndicator(),
          Expanded(
            child: participants.isEmpty
                ? Center(
                    child: Text(
                      tr('Connecting to the room…', 'جارٍ الاتصال بالغرفة…'),
                    ),
                  )
                : GridView.builder(
                    padding: const EdgeInsets.all(16),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: wide ? 3 : 2,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                      childAspectRatio: wide ? 1.2 : 0.86,
                    ),
                    itemCount: participants.length,
                    itemBuilder: (context, index) => participants[index],
                  ),
          ),
          SafeArea(
            top: false,
            child: Container(
              margin: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              decoration: BoxDecoration(
                color: colors.surfaceContainerHigh,
                borderRadius: BorderRadius.circular(28),
                border: Border.all(color: colors.outlineVariant),
              ),
              child: Wrap(
                alignment: WrapAlignment.center,
                spacing: 12,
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
                    style: IconButton.styleFrom(backgroundColor: colors.error),
                    tooltip: tr('Leave call', 'إنهاء المكالمة'),
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.call_end),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CallTile extends StatelessWidget {
  final String label;
  final RTCVideoRenderer renderer;
  final bool video, micOn, mirror, active;
  final String? avatarUrl;
  final int hue;
  const _CallTile({
    required this.label,
    required this.renderer,
    required this.video,
    required this.micOn,
    required this.active,
    this.avatarUrl,
    this.mirror = false,
    required this.hue,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final avatarColor = HSLColor.fromAHSL(
      1,
      hue.toDouble(),
      0.54,
      0.52,
    ).toColor();
    return Card(
      clipBehavior: Clip.antiAlias,
      color: colors.surfaceContainer,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (video)
            RTCVideoView(renderer, mirror: mirror)
          else
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [colors.surfaceContainerHigh, colors.surface],
                ),
              ),
              child: Center(
                child: _VoiceAvatar(
                  label: label,
                  color: avatarColor,
                  avatarUrl: avatarUrl,
                  active: active,
                ),
              ),
            ),
          Align(
            alignment: Alignment.bottomCenter,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Colors.transparent,
                    Colors.black.withValues(alpha: .72),
                  ],
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  Icon(
                    micOn ? Icons.mic : Icons.mic_off,
                    color: Colors.white,
                    size: 18,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _VoiceAvatar extends StatefulWidget {
  final String label;
  final Color color;
  final bool active;
  final String? avatarUrl;
  const _VoiceAvatar({
    required this.label,
    required this.color,
    required this.active,
    this.avatarUrl,
  });
  @override
  State<_VoiceAvatar> createState() => _VoiceAvatarState();
}

class _VoiceAvatarState extends State<_VoiceAvatar>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse;

  Widget _initials() => CircleAvatar(
    backgroundColor: widget.color.withValues(alpha: .22),
    child: Text(
      widget.label.isEmpty ? '?' : widget.label.characters.first.toUpperCase(),
      style: TextStyle(
        color: widget.color,
        fontSize: 40,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
  @override
  void initState() {
    super.initState();
    _pulse = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    );
    if (widget.active) _pulse.repeat(reverse: true);
  }

  @override
  void didUpdateWidget(covariant _VoiceAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.active && !_pulse.isAnimating) _pulse.repeat(reverse: true);
    if (!widget.active && _pulse.isAnimating) _pulse.stop();
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _pulse,
    builder: (context, child) {
      final size = widget.active ? 1 + _pulse.value * .035 : 1.0;
      return Transform.scale(
        scale: size,
        child: Container(
          width: 132,
          height: 132,
          padding: const EdgeInsets.all(7),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(
              color: widget.active
                  ? widget.color.withValues(alpha: .55 + _pulse.value * .4)
                  : Theme.of(context).colorScheme.outlineVariant,
              width: widget.active ? 4 : 2,
            ),
            boxShadow: widget.active
                ? [
                    BoxShadow(
                      color: widget.color.withValues(alpha: .22),
                      blurRadius: 20 + _pulse.value * 12,
                      spreadRadius: 2,
                    ),
                  ]
                : const [],
          ),
          child: ClipOval(
            child: widget.avatarUrl == null
                ? _initials()
                : Image.network(
                    widget.avatarUrl!,
                    width: 118,
                    height: 118,
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stack) => _initials(),
                  ),
          ),
        ),
      );
    },
  );
}
