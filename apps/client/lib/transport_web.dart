// ignore: deprecated_member_use
import 'dart:html' as html;
import 'dart:convert';
import 'dart:async';

import 'transport_base.dart';

WorkspaceTransport createTransport(
  String url, {
  String? username,
  String? password,
}) => BrowserTransport(url, username: username, password: password);

class BrowserTransport implements WorkspaceTransport {
  final String base;
  final String? authorization;
  html.EventSource? events;
  BrowserTransport(String url, {String? username, String? password})
    : base = url.replaceFirst(RegExp(r'/$'), ''),
      authorization = username == null || username.isEmpty || password == null
          ? null
          : 'Basic ${base64Encode(utf8.encode('$username:$password'))}';
  Future<Map<String, dynamic>> request(
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final response = await html.HttpRequest.request(
      '$base$path',
      method: body == null ? 'GET' : 'POST',
      requestHeaders: {
        if (body != null) 'Content-Type': 'application/json',
        if (authorization != null) 'Authorization': authorization!,
      },
      sendData: body == null ? null : jsonEncode(body),
    );
    return jsonDecode(response.responseText ?? '{}') as Map<String, dynamic>;
  }

  @override
  Future<Map<String, dynamic>> getWorkspace() => request('/api/workspace');
  @override
  Future<Map<String, dynamic>> send(Map<String, dynamic> command) =>
      request('/api/commands', command);
  @override
  Future<String> upload(String name, String mime, List<int> bytes) async {
    final result = await request('/api/attachments', {
      'name': name,
      'mime': mime,
      'content': base64Encode(bytes),
    });
    return result['id'] as String;
  }

  @override
  Future<Map<String, dynamic>> importTheme(String url) async {
    final result = await request('/api/themes/import', {'url': url});
    return Map<String, dynamic>.from(result['theme'] as Map);
  }

  @override
  Future<Map<String, dynamic>> call(String action, Map<String, dynamic> body) =>
      request('/api/calls/$action', body);
  @override
  Stream<Map<String, dynamic>> callEvents(String peer) {
    late StreamController<Map<String, dynamic>> controller;
    html.EventSource? source;
    controller = StreamController(
      onListen: () {
        source = html.EventSource(
          Uri.parse(
            '$base/api/call-events',
          ).replace(queryParameters: {'peer': peer}).toString(),
        );
        source!.onMessage.listen(
          (event) => controller.add(
            jsonDecode(event.data as String) as Map<String, dynamic>,
          ),
        );
        source!.onError.listen(
          (_) => controller.addError(Exception('Call connection lost.')),
        );
      },
      onCancel: () => source?.close(),
    );
    return controller.stream;
  }

  @override
  void listen(void Function() changed, void Function() disconnected) {
    events = html.EventSource('$base/api/events');
    events!.onMessage.listen((_) => changed());
    events!.onError.listen((_) => disconnected());
  }

  @override
  void close() => events?.close();
}
