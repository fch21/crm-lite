import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:go_router/go_router.dart';
import 'package:universal_html/html.dart' as html;

class FileItem {
  final String key;
  final String? filename;
  final String? contentType;
  final int? size;
  final String? fileId;
  FileItem({required this.key, this.filename, this.contentType, this.size, this.fileId});
  factory FileItem.fromJson(Map<String, dynamic> j) => FileItem(
        key: j['key'] ?? '',
        filename: j['filename'] as String?,
        contentType: j['contentType'] as String?,
        size: (j['size'] as num?)?.toInt(),
        fileId: j['fileId'] as String?,
      );
}

final filesProvider = FutureProvider<List<FileItem>>((ref) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) return [];
  final res = await http.get(Uri.parse('${cfg.apiUrl}/files'), headers: {
    'Authorization': 'Bearer $token',
  });
  if (res.statusCode != 200) {
    throw Exception('Failed: ${res.statusCode} ${res.body}');
  }
  final body = jsonDecode(res.body) as Map<String, dynamic>;
  final items = (body['items'] as List?) ?? [];
  return items.map((e) => FileItem.fromJson(e as Map<String, dynamic>)).toList();
});

class FilesPage extends ConsumerWidget {
  const FilesPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final files = ref.watch(filesProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Files'),
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/'),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _selectAndUpload(context, ref),
        icon: const Icon(Icons.upload_file),
        label: const Text('Upload'),
      ),
      body: files.when(
        data: (list) => ListView.builder(
          itemCount: list.length,
          itemBuilder: (_, i) {
            final f = list[i];
            return Card(
              child: ListTile(
                leading: const Icon(Icons.insert_drive_file_outlined),
                title: Text(f.filename ?? f.key, style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text('${f.contentType ?? '-'}${f.size != null ? ' • ${f.size} bytes' : ''}'),
                trailing: IconButton(
                tooltip: 'Open in new tab',
                onPressed: () async {
                  final cfg = ref.read(configProvider);
                  final token = ref.read(idTokenProvider);
                  if (cfg == null || token == null) return;
                  final res = await http.get(
                    Uri.parse('${cfg.apiUrl}/files/presign').replace(queryParameters: {'key': f.key}),
                    headers: {'Authorization': 'Bearer $token'},
                  );
                  if (res.statusCode == 200) {
                    final j = jsonDecode(res.body) as Map<String, dynamic>;
                    final url = j['url'] as String;
                    html.window.open(url, '_blank');
                  } else {
                    if (context.mounted) {
                      showDialog(
                        context: context,
                        builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Presign GET failed: ${res.statusCode}\n${res.body}')),
                      );
                    }
                  }
                },
                icon: const Icon(Icons.open_in_new),
              ),
              onLongPress: f.fileId == null
                  ? null
                  : () async {
                      final confirmed = await showDialog<bool>(
                        context: context,
                        builder: (_) => AlertDialog(
                          title: const Text('Delete File'),
                          content: Text('Delete ${f.filename ?? f.key}?'),
                          actions: [
                            TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
                            FilledButton(onPressed: () => Navigator.of(context).pop(true), child: const Text('Delete')),
                          ],
                        ),
                      );
                      if (confirmed != true) return;
                      final cfg = ref.read(configProvider);
                      final token = ref.read(idTokenProvider);
                      if (cfg == null || token == null) return;
                      final res = await http.delete(
                        Uri.parse('${cfg.apiUrl}/files/${f.fileId}'),
                        headers: {'Authorization': 'Bearer $token'},
                      );
                      if (res.statusCode == 204 || res.statusCode == 200) {
                        ref.invalidate(filesProvider);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('File deleted')));
                        }
                      } else {
                        if (context.mounted) {
                          showDialog(
                            context: context,
                            builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Delete failed: ${res.statusCode}\n${res.body}')),
                          );
                        }
                      }
                    },
              )
            );
          },
        ),
        error: (e, st) => Padding(
          padding: const EdgeInsets.all(16),
          child: Text('Error: $e'),
        ),
        loading: () => const Center(child: CircularProgressIndicator()),
      ),
    );
  }
}

Future<void> _selectAndUpload(BuildContext context, WidgetRef ref) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) return;

  final input = html.FileUploadInputElement()..accept = '*/*';
  input.click();
  await input.onChange.first;
  final file = input.files != null && input.files!.isNotEmpty ? input.files!.first : null;
  if (file == null) return;

  final reader = html.FileReader();
  reader.readAsArrayBuffer(file);
  await reader.onLoad.first;
  final result = reader.result;
  late Uint8List bytes;
  if (result is ByteBuffer) {
    bytes = result.asUint8List();
  } else if (result is Uint8List) {
    bytes = result;
  } else if (result is List<int>) {
    bytes = Uint8List.fromList(result);
  } else {
    throw Exception('Unsupported file buffer type: ${result.runtimeType}');
  }
  final contentType = file.type.isNotEmpty ? file.type : 'application/octet-stream';

  // 1) presign
  final presignRes = await http.post(
    Uri.parse('${cfg.apiUrl}/uploads/presign'),
    headers: {
      'Authorization': 'Bearer $token',
      'Content-Type': 'application/json',
    },
    body: jsonEncode({'contentType': contentType}),
  );
  if (presignRes.statusCode != 200) {
    if (context.mounted) {
      showDialog(
        context: context,
        builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Presign failed: ${presignRes.statusCode}\n${presignRes.body}')),
      );
    }
    return;
  }
  final p = jsonDecode(presignRes.body) as Map<String, dynamic>;
  final url = p['url'] as String;
  final key = p['key'] as String;

  // 2) PUT to S3 signed URL
  final putRes = await http.put(Uri.parse(url), headers: {'Content-Type': contentType}, body: bytes);
  if (putRes.statusCode != 200) {
    if (context.mounted) {
      showDialog(
        context: context,
        builder: (_) => AlertDialog(title: const Text('Error'), content: Text('S3 upload failed: ${putRes.statusCode}\n${putRes.body}')),
      );
    }
    return;
  }

  // 3) POST metadata
  final metaRes = await http.post(
    Uri.parse('${cfg.apiUrl}/files'),
    headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
    body: jsonEncode({'key': key, 'filename': file.name, 'contentType': contentType, 'size': file.size}),
  );
  if (metaRes.statusCode != 201 && metaRes.statusCode != 200) {
    if (context.mounted) {
      showDialog(
        context: context,
        builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Metadata failed: ${metaRes.statusCode}\n${metaRes.body}')),
      );
    }
    return;
  }

  // 4) refresh list
  ref.invalidate(filesProvider);
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('File uploaded')));
  }
}


