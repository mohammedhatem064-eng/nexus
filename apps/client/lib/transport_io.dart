import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'transport_base.dart';

WorkspaceTransport createTransport(
  String url, {
  String? username,
  String? password,
}) => NativeTransport(url, username: username, password: password);

class NativeTransport implements WorkspaceTransport {
  final String base;
  final String? authorization;
  final HttpClient client = HttpClient();
  Timer? retry;
  StreamSubscription<String>? stream;
  bool closed = false;
  NativeTransport(String url, {String? username, String? password})
    : base = url.replaceFirst(RegExp(r'/$'), ''),
      authorization = username == null || username.isEmpty || password == null
          ? null
          : 'Basic ${base64Encode(utf8.encode('$username:$password'))}';

  Future<Map<String, dynamic>> request(
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final uri = Uri.parse('$base$path');
    final req = body == null
        ? await client.getUrl(uri)
        : await client.postUrl(uri);
    if (authorization != null)
      req.headers.set(HttpHeaders.authorizationHeader, authorization!);
    if (body != null) {
      req.headers.contentType = ContentType.json;
      req.write(jsonEncode(body));
    }
    final response = await req.close();
    if (response.statusCode == 401)
      throw Exception(
        'Authentication failed. Check the server credentials in Settings.',
      );
    final result =
        jsonDecode(await utf8.decoder.bind(response).join())
            as Map<String, dynamic>;
    if (response.statusCode >= 400)
      throw Exception(result['error'] ?? 'Request failed');
    return result;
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
  Stream<Map<String, dynamic>> callEvents(String peer) async* {
    final req = await client.getUrl(
      Uri.parse(
        '$base/api/call-events',
      ).replace(queryParameters: {'peer': peer}),
    );
    if (authorization != null)
      req.headers.set(HttpHeaders.authorizationHeader, authorization!);
    final response = await req.close();
    if (response.statusCode >= 400)
      throw Exception('Call connection failed (${response.statusCode}).');
    await for (final line
        in response.transform(utf8.decoder).transform(const LineSplitter())) {
      if (line.startsWith('data: '))
        yield jsonDecode(line.substring(6)) as Map<String, dynamic>;
    }
  }

  @override
  void listen(void Function() changed, void Function() disconnected) {
    late void Function() reconnect;
    Future<void> connect() async {
      if (closed) return;
      try {
        final req = await client.getUrl(Uri.parse('$base/api/events'));
        if (authorization != null)
          req.headers.set(HttpHeaders.authorizationHeader, authorization!);
        final response = await req.close();
        if (closed) return;
        stream = response
            .transform(utf8.decoder)
            .transform(const LineSplitter())
            .listen(
              (line) {
                if (line.startsWith('data:')) changed();
              },
              onError: (_) => reconnect(),
              onDone: reconnect,
              cancelOnError: true,
            );
      } catch (_) {
        reconnect();
      }
    }

    reconnect = () {
      if (closed) return;
      disconnected();
      retry?.cancel();
      retry = Timer(const Duration(seconds: 3), connect);
    };
    connect();
  }

  @override
  void close() {
    closed = true;
    retry?.cancel();
    stream?.cancel();
    client.close(force: true);
  }
}
