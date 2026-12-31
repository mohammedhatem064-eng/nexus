import 'transport_base.dart';
import 'transport_stub.dart'
    if (dart.library.io) 'transport_io.dart'
    if (dart.library.html) 'transport_web.dart'
    as platform;

WorkspaceTransport createTransport(
  String url, {
  String? username,
  String? password,
}) => platform.createTransport(url, username: username, password: password);
