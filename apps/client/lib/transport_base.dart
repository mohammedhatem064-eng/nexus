abstract class WorkspaceTransport {
  Future<Map<String, dynamic>> getWorkspace();
  Future<Map<String, dynamic>> send(Map<String, dynamic> command);
  Future<String> upload(String name, String mime, List<int> bytes);
  Future<Map<String, dynamic>> importTheme(String url);
  Future<Map<String, dynamic>> call(String action, Map<String, dynamic> body);
  Stream<Map<String, dynamic>> callEvents(String peer);
  void listen(void Function() changed, void Function() disconnected);
  void close();
}
