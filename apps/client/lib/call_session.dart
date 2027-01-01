import 'dart:async';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'transport_base.dart';

class CallSession extends ChangeNotifier {
  final WorkspaceTransport transport;
  final String room;
  final String peer =
      '${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(1 << 30)}';
  final Map<String, RTCPeerConnection> connections = {};
  final Map<String, RTCVideoRenderer> remote = {};
  final Map<String, List<RTCIceCandidate>> candidates = {};
  final Map<String, String> remoteNames = {}, remoteAvatars = {};
  final Set<String> speakingPeers = {};
  final RTCVideoRenderer localRenderer = RTCVideoRenderer();
  MediaStream? local, cameraStream, screen;
  StreamSubscription? events;
  Timer? activityTimer;
  Future<void> queue = Future.value();
  bool closed = false, ready = false, muted = false, cameraOn = false;
  bool localSpeaking = false, checkingActivity = false;
  String? error;
  CallSession(this.transport, this.room);
  void update() {
    if (!closed) notifyListeners();
  }

  void fail(Object e) {
    if (!closed) {
      error = '$e';
      update();
    }
  }

  Future<void> post(String action, Map<String, dynamic> data) async {
    await transport.call(action, {'peer': peer, ...data});
  }

  Future<void> start(
    bool video, {
    String displayName = 'Guest',
    String? avatarUrl,
  }) async {
    try {
      await localRenderer.initialize();
      local = await navigator.mediaDevices.getUserMedia({
        'audio': true,
        'video': video,
      });
      cameraOn = video;
      localRenderer.srcObject = local;
      final connected = Completer<void>();
      events = transport
          .callEvents(peer)
          .listen(
            (event) {
              if (event['type'] == 'ready') {
                if (!connected.isCompleted) connected.complete();
                return;
              }
              queue = queue
                  .then((_) => handle(event))
                  .catchError((Object e) => fail(e));
            },
            onError: (Object e) {
              if (!connected.isCompleted) connected.completeError(e);
              fail(e);
            },
            onDone: () {
              if (!closed) fail('Call connection lost.');
            },
          );
      await connected.future.timeout(const Duration(seconds: 15));
      final result = await transport.call('join', {
        'peer': peer,
        'room': room,
        'name': displayName,
        'avatarUrl': avatarUrl,
      });
      for (final item in (result['participants'] as List? ?? const [])) {
        if (item is Map) {
          final id = item['peer'] as String?;
          if (id != null) _rememberPeer(id, item);
        }
      }
      for (final id in (result['peers'] as List).cast<String>()) {
        final pc = await connection(id, true);
        final offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await post('signal', {
          'to': id,
          'payload': {'description': offer.toMap()},
        });
      }
      ready = true;
      activityTimer = Timer.periodic(
        const Duration(milliseconds: 300),
        (_) => _refreshVoiceActivity(),
      );
      update();
    } catch (e) {
      fail(e);
      await finish();
    }
  }

  Future<RTCPeerConnection> connection(String id, bool offer) async {
    final existing = connections[id];
    if (existing != null) return existing;
    final pc = await createPeerConnection({
      'iceServers': [],
      'sdpSemantics': 'unified-plan',
    });
    connections[id] = pc;
    for (final track in local!.getAudioTracks()) {
      await pc.addTrack(track, local!);
    }
    if (offer) {
      final video = await pc.addTransceiver(
        kind: RTCRtpMediaType.RTCRtpMediaTypeVideo,
        init: RTCRtpTransceiverInit(direction: TransceiverDirection.SendRecv),
      );
      await video.sender.replaceTrack(
        (screen ?? cameraStream ?? local)?.getVideoTracks().firstOrNull,
      );
    }
    pc.onIceCandidate = (candidate) {
      if (candidate.candidate != null)
        post('signal', {
          'to': id,
          'payload': {'candidate': candidate.toMap()},
        }).catchError(fail);
    };
    pc.onTrack = (event) async {
      if (event.streams.isEmpty || closed) return;
      var renderer = remote[id];
      if (renderer == null) {
        renderer = RTCVideoRenderer();
        await renderer.initialize();
        remote[id] = renderer;
      }
      renderer.srcObject = event.streams.first;
      update();
    };
    return pc;
  }

  Future<void> handle(Map<String, dynamic> event) async {
    if (closed) return;
    final id = event['peer'] as String?;
    if (id == null) return;
    if (event['type'] == 'left') {
      await connections.remove(id)?.close();
      await remote.remove(id)?.dispose();
      candidates.remove(id);
      remoteNames.remove(id);
      remoteAvatars.remove(id);
      speakingPeers.remove(id);
      update();
      return;
    }
    if (event['type'] == 'joined' || event['type'] == 'signal') {
      _rememberPeer(id, event);
      if (event['type'] == 'joined') {
        update();
        return;
      }
    }
    if (event['type'] != 'signal') return;
    final pc = await connection(id, false);
    final payload = Map<String, dynamic>.from(event['payload'] as Map);
    if (payload['description'] != null) {
      final d = payload['description'] as Map;
      await pc.setRemoteDescription(
        RTCSessionDescription(d['sdp'] as String?, d['type'] as String?),
      );
      if (d['type'] == 'offer') {
        final transceivers = await pc.getTransceivers();
        if (transceivers.length > 1) {
          final video = transceivers.last;
          await video.setDirection(TransceiverDirection.SendRecv);
          await video.sender.replaceTrack(
            (screen ?? cameraStream ?? local)?.getVideoTracks().firstOrNull,
          );
        }
        final answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await post('signal', {
          'to': id,
          'payload': {'description': answer.toMap()},
        });
      }
      for (final candidate in candidates.remove(id) ?? <RTCIceCandidate>[]) {
        await pc.addCandidate(candidate);
      }
    } else if (payload['candidate'] != null) {
      final c = payload['candidate'] as Map;
      final candidate = RTCIceCandidate(
        c['candidate'] as String?,
        c['sdpMid'] as String?,
        c['sdpMLineIndex'] as int?,
      );
      if (await pc.getRemoteDescription() != null) {
        await pc.addCandidate(candidate);
      } else {
        (candidates[id] ??= []).add(candidate);
      }
    }
  }

  void _rememberPeer(String id, Map<dynamic, dynamic> data) {
    final name = data['name'];
    if (name is String && name.trim().isNotEmpty) {
      final cleanName = name.trim();
      remoteNames[id] = cleanName.length > 40
          ? cleanName.substring(0, 40)
          : cleanName;
    }
    final rawAvatar = data['avatarUrl'];
    if (rawAvatar is String && rawAvatar.length <= 2048) {
      final uri = Uri.tryParse(rawAvatar);
      if (uri != null &&
          uri.scheme == 'https' &&
          uri.host.isNotEmpty &&
          uri.userInfo.isEmpty) {
        remoteAvatars[id] = uri.toString();
      }
    }
  }

  Future<void> _refreshVoiceActivity() async {
    if (closed || checkingActivity || !ready) return;
    checkingActivity = true;
    final nextSpeaking = <String>{};
    var nextLocalSpeaking = false;
    try {
      for (final entry in connections.entries) {
        try {
          final reports = await entry.value.getStats();
          for (final report in reports) {
            final values = report.values;
            final kind = values['kind'] ?? values['mediaType'];
            final level = values['audioLevel'];
            if (kind != 'audio' || level is! num || level <= 0.04) continue;
            if (report.type == 'inbound-rtp') {
              nextSpeaking.add(entry.key);
            } else if (report.type == 'media-source' ||
                report.type == 'outbound-rtp') {
              nextLocalSpeaking = true;
            }
          }
        } catch (_) {
          // Stats are optional on some WebRTC platform implementations.
        }
      }
      if (closed) return;
      if (!setEquals(speakingPeers, nextSpeaking) ||
          localSpeaking != nextLocalSpeaking) {
        speakingPeers
          ..clear()
          ..addAll(nextSpeaking);
        localSpeaking = nextLocalSpeaking;
        update();
      }
    } finally {
      checkingActivity = false;
    }
  }

  void toggleMute() {
    muted = !muted;
    for (final t in local?.getAudioTracks() ?? []) {
      t.enabled = !muted;
    }
    update();
  }

  Future<void> replaceVideo(MediaStreamTrack? track) async {
    for (final pc in connections.values) {
      final transceivers = await pc.getTransceivers();
      if (transceivers.length > 1)
        await transceivers.last.sender.replaceTrack(track);
    }
  }

  Future<void> toggleCamera() async {
    try {
      if (cameraOn) {
        cameraOn = false;
        if (screen == null) await replaceVideo(null);
        for (final t in (cameraStream ?? local)?.getVideoTracks() ?? []) {
          t.enabled = false;
        }
      } else {
        if ((cameraStream ?? local)?.getVideoTracks().isEmpty ?? true) {
          cameraStream = await navigator.mediaDevices.getUserMedia({
            'video': true,
            'audio': false,
          });
        }
        final track = (cameraStream ?? local)?.getVideoTracks().firstOrNull;
        if (track != null) {
          track.enabled = true;
          cameraOn = true;
          if (screen == null) await replaceVideo(track);
        }
      }
      if (screen == null)
        localRenderer.srcObject = cameraOn ? (cameraStream ?? local) : local;
      update();
    } catch (e) {
      fail(e);
    }
  }

  Future<void> share([String? source]) async {
    try {
      if (screen != null) {
        await screen!.dispose();
        screen = null;
        final track = cameraOn
            ? (cameraStream ?? local)?.getVideoTracks().firstOrNull
            : null;
        await replaceVideo(track);
        localRenderer.srcObject = cameraStream ?? local;
      } else {
        screen = await navigator.mediaDevices.getDisplayMedia({
          'video': source == null
              ? true
              : {
                  'deviceId': {'exact': source},
                },
        });
        final track = screen!.getVideoTracks().first;
        track.onEnded = () {
          if (!closed && screen != null) share();
        };
        await replaceVideo(track);
        localRenderer.srcObject = screen;
      }
      update();
    } catch (e) {
      fail(e);
    }
  }

  Future<void> finish() async {
    if (closed) return;
    closed = true;
    activityTimer?.cancel();
    activityTimer = null;
    speakingPeers.clear();
    localSpeaking = false;
    await events?.cancel();
    try {
      await post('leave', {});
    } catch (_) {}
    for (final pc in connections.values) {
      await pc.close();
      await pc.dispose();
    }
    for (final renderer in remote.values) {
      await renderer.dispose();
    }
    await screen?.dispose();
    await cameraStream?.dispose();
    await local?.dispose();
    await localRenderer.dispose();
  }

  @override
  void dispose() {
    unawaited(finish());
    super.dispose();
  }
}
