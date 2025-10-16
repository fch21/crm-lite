import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:go_router/go_router.dart';
import 'package:crm_lite_app/deals_page.dart';

final dealDetailsProvider = FutureProvider.family<Map<String, dynamic>, String>((ref, dealId) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) throw Exception('Not authenticated');
  final res = await http.get(Uri.parse('${cfg.apiUrl}/deals/$dealId'), headers: {
    'Authorization': 'Bearer $token',
  });
  if (res.statusCode != 200) throw Exception('Failed: ${res.statusCode} ${res.body}');
  return jsonDecode(res.body) as Map<String, dynamic>;
});

class DealDetailsPage extends ConsumerWidget {
  final String dealId;
  const DealDetailsPage({super.key, required this.dealId});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final details = ref.watch(dealDetailsProvider(dealId));
    return Scaffold(
      appBar: AppBar(
        title: Text('Deal $dealId'),
        actions: [
          IconButton(
            tooltip: 'Edit',
            onPressed: () async {
              final current = details.asData?.value;
              if (current == null) return;
              await _openEditDialog(context, ref, dealId, current);
            },
            icon: const Icon(Icons.edit_outlined),
          ),
          IconButton(
            tooltip: 'Delete',
            onPressed: () async => _confirmDelete(context, ref, dealId),
            icon: const Icon(Icons.delete_outline),
          ),
        ],
      ),
      body: details.when(
        data: (j) => Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _kv('Title', j['title']),
            _kv('Stage', j['stage']),
            _kv('Status', j['status']),
            _kv('DueAt', formatIso(j['dueAt'] as String?)),
            _kv('Value', '${j['value']}'),
            _kv('ContactId', j['contactId']?.toString()),
            const Divider(),
            _kv('Version', '${j['version']}'),
            _kv('CreatedAt', formatIso(j['createdAt'] as String?)),
            _kv('UpdatedAt', formatIso(j['updatedAt'] as String?)),
          ]),
        ),
        error: (e, st) => Padding(
          padding: const EdgeInsets.all(16),
          child: Text('Error: $e'),
        ),
        loading: () => const Center(child: CircularProgressIndicator()),
      ),
    );
  }

  Widget _kv(String k, String? v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(children: [
        SizedBox(width: 120, child: Text(k, style: const TextStyle(fontWeight: FontWeight.bold))),
        Expanded(child: Text(v ?? '-')),
      ]),
    );
  }
}

Future<void> _reload(WidgetRef ref, String dealId) async {
  await ref.refresh(dealDetailsProvider(dealId).future);
}

Future<void> _openEditDialog(
  BuildContext context,
  WidgetRef ref,
  String dealId,
  Map<String, dynamic> current,
) async {
  final formKey = GlobalKey<FormState>();
  final titleCtrl = TextEditingController(text: current['title'] ?? '');
  final stageCtrl = TextEditingController(text: current['stage'] ?? '');
  final statusCtrl = TextEditingController(text: current['status'] ?? '');
  final dueAtCtrl = TextEditingController(text: current['dueAt'] ?? '');
  final valueCtrl = TextEditingController(text: current['value']?.toString() ?? '');
  final int version = (current['version'] as int?) ?? 1;

  Future<void> submit() async {
    if (!formKey.currentState!.validate()) return;
    final cfg = ref.read(configProvider);
    final token = ref.read(idTokenProvider);
    if (cfg == null || token == null) return;
    // Enviar stage e status sempre juntos para manter GSI2 consistente
    final payload = <String, dynamic>{
      'dealId': dealId,
      'version': version,
      'title': titleCtrl.text.trim(),
      'stage': stageCtrl.text.trim(),
      'status': statusCtrl.text.trim(),
      if (dueAtCtrl.text.trim().isNotEmpty) 'dueAt': dueAtCtrl.text.trim(),
      if (valueCtrl.text.trim().isNotEmpty) 'value': num.tryParse(valueCtrl.text.trim()),
    };
    final res = await http.put(
      Uri.parse('${cfg.apiUrl}/deals/$dealId'),
      headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    );
    if (res.statusCode == 200) {
      // Ensure list view refreshes when navigating back
      ref.invalidate(dealsProvider);
      await _reload(ref, dealId);
      if (context.mounted) Navigator.of(context).pop();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Deal updated')));
      }
    } else if (res.statusCode == 412) {
      if (context.mounted) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(
            title: const Text('Out of date'),
            content: const Text('This deal was modified elsewhere. Reload and try again.'),
            actions: [
              TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Close')),
              FilledButton(onPressed: () async { Navigator.of(context).pop(); await _reload(ref, dealId); }, child: const Text('Reload')),
            ],
          ),
        );
      }
    } else {
      if (context.mounted) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Failed: ${res.statusCode}\n${res.body}')),
        );
      }
    }
  }

  await showDialog(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Edit Deal'),
      content: SizedBox(
        width: 480,
        child: Form(
          key: formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'title'),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                ),
                TextFormField(
                  controller: stageCtrl,
                  decoration: const InputDecoration(labelText: 'stage'),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                ),
                TextFormField(
                  controller: statusCtrl,
                  decoration: const InputDecoration(labelText: 'status'),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                ),
                TextFormField(
                  controller: dueAtCtrl,
                  decoration: const InputDecoration(labelText: 'dueAt (ISO, optional)'),
                ),
                TextFormField(
                  controller: valueCtrl,
                  decoration: const InputDecoration(labelText: 'value (number, optional)'),
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        FilledButton(onPressed: submit, child: const Text('Save')),
      ],
    ),
  );
}

Future<void> _confirmDelete(BuildContext context, WidgetRef ref, String dealId) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Delete Deal'),
      content: Text('Are you sure you want to delete $dealId?'),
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
  final res = await http.delete(Uri.parse('${cfg.apiUrl}/deals/$dealId'), headers: {'Authorization': 'Bearer $token'});
  if (res.statusCode == 204 || res.statusCode == 200) {
    // Go back to list and refresh
    if (context.mounted) {
      // Invalidate the list so it refetches when we return
      ref.invalidate(dealsProvider);
      context.go('/deals');
      // After navigating back, we also want to refresh the list provider if exists.
      // dealsProvider is in deals_page.dart; a light ping can be done by popping a toast only.
      // The list page will refetch on resume due to provider caching + no keepAlive.
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Deal deleted')));
    }
  } else {
    if (context.mounted) {
      showDialog(
        context: context,
        builder: (_) => AlertDialog(title: const Text('Error'), content: Text('Failed: ${res.statusCode}\n${res.body}')),
      );
    }
  }
}


