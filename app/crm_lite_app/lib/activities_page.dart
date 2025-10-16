import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:go_router/go_router.dart';

class ActivityItem {
  final String type;
  final String createdAt;
  final String? dealId;
  final String? contactId;
  final Map<String, dynamic>? payload;
  ActivityItem({required this.type, required this.createdAt, this.dealId, this.contactId, this.payload});
  factory ActivityItem.fromJson(Map<String, dynamic> j) => ActivityItem(
        type: j['type'] ?? '-',
        createdAt: j['createdAt'] ?? '-',
        dealId: j['dealId'] as String?,
        contactId: j['contactId'] as String?,
        payload: (j['payload'] as Map?)?.cast<String, dynamic>(),
      );
}

final activitiesQueryProvider = StateProvider<String?>((ref) => null); // type filter

final activitiesProvider = FutureProvider<List<ActivityItem>>((ref) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) return [];
  final type = ref.watch(activitiesQueryProvider);
  final uri = Uri.parse('${cfg.apiUrl}/activities').replace(queryParameters: type == null || type.isEmpty ? null : {'type': type});
  final res = await http.get(uri, headers: {'Authorization': 'Bearer $token'});
  if (res.statusCode != 200) throw Exception('Failed: ${res.statusCode} ${res.body}');
  final j = jsonDecode(res.body) as Map<String, dynamic>;
  final items = (j['items'] as List?) ?? [];
  return items.map((e) => ActivityItem.fromJson(e as Map<String, dynamic>)).toList();
});

class ActivitiesPage extends ConsumerWidget {
  const ActivitiesPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(activitiesProvider);
    final type = ref.watch(activitiesQueryProvider) ?? '';
    return Scaffold(
      appBar: AppBar(
        title: const Text('Activities'),
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/'),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            SizedBox(
              width: 260,
              child: TextFormField(
                initialValue: type,
                decoration: const InputDecoration(labelText: 'type (e.g., deal.created)'),
                onChanged: (v) => ref.read(activitiesQueryProvider.notifier).state = v.trim().isEmpty ? null : v.trim(),
              ),
            ),
          ]),
        ),
        const Divider(height: 1),
        Expanded(
          child: items.when(
            data: (list) => ListView.builder(
              itemCount: list.length,
              itemBuilder: (_, i) {
                final a = list[i];
                final payloadStr = a.payload == null ? '' : jsonEncode(a.payload);
                return Card(
                  color: Colors.white,
                  child: ListTile(
                    leading: const Icon(Icons.history),
                    title: Text(a.type, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${formatIso(a.createdAt)}${a.dealId != null ? ' • deal=${a.dealId}' : ''}${a.contactId != null ? ' • contact=${a.contactId}' : ''}\n$payloadStr'),
                  ),
                );
              },
            ),
            error: (e, st) => Padding(padding: const EdgeInsets.all(16), child: Text('Error: $e')),
            loading: () => const Center(child: CircularProgressIndicator()),
          ),
        ),
      ]),
    );
  }
}


