import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:go_router/go_router.dart';

class Deal {
  final String dealId;
  final String title;
  final String stage;
  final String status;
  final String? dueAt;
  final num? value;
  Deal({required this.dealId, required this.title, required this.stage, required this.status, this.dueAt, this.value});
  factory Deal.fromJson(Map<String, dynamic> j) => Deal(
        dealId: j['dealId'] ?? '',
        title: j['title'] ?? '',
        stage: j['stage'] ?? '',
        status: j['status'] ?? '',
        dueAt: j['dueAt'] as String?,
        value: j['value'] as num?,
      );
}

final dealsQueryProvider = StateProvider<Map<String, String?>>((ref) => {
      'stage': null,
      'status': null,
    });

final dealsProvider = FutureProvider<List<Deal>>((ref) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) return [];
  final q = ref.watch(dealsQueryProvider);
  final params = <String, String>{};
  if ((q['stage'] ?? '').isNotEmpty) params['stage'] = q['stage']!;
  if ((q['status'] ?? '').isNotEmpty) params['status'] = q['status']!;
  final uri = Uri.parse('${cfg.apiUrl}/deals').replace(queryParameters: params.isEmpty ? null : params);
  final res = await http.get(uri, headers: {'Authorization': 'Bearer $token'});
  if (res.statusCode != 200) throw Exception('Failed: ${res.statusCode} ${res.body}');
  final json = jsonDecode(res.body) as Map<String, dynamic>;
  final items = (json['items'] as List?) ?? [];
  return items.map((e) => Deal.fromJson(e as Map<String, dynamic>)).toList();
});

class DealsPage extends ConsumerWidget {
  const DealsPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final deals = ref.watch(dealsProvider);
    final q = ref.watch(dealsQueryProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Deals'),
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/'),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openCreateDialog(context, ref),
        icon: const Icon(Icons.add),
        label: const Text('Create'),
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            SizedBox(
              width: 200,
              child: TextFormField(
                initialValue: q['stage'] ?? '',
                decoration: const InputDecoration(labelText: 'stage'),
                onChanged: (v) => ref.read(dealsQueryProvider.notifier).state = {
                  ...q,
                  'stage': v.trim().isEmpty ? null : v.trim(),
                },
              ),
            ),
            const SizedBox(width: 12),
            SizedBox(
              width: 200,
              child: TextFormField(
                initialValue: q['status'] ?? '',
                decoration: const InputDecoration(labelText: 'status'),
                onChanged: (v) => ref.read(dealsQueryProvider.notifier).state = {
                  ...q,
                  'status': v.trim().isEmpty ? null : v.trim(),
                },
              ),
            ),
            // Filters apply instantly on change; no Apply button needed
          ]),
        ),
        const Divider(height: 1),
        Expanded(
          child: deals.when(
            data: (list) => ListView.builder(
              itemCount: list.length,
              itemBuilder: (_, i) {
                final d = list[i];
                return Card(
                  child: ListTile(
                    title: Text(d.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${d.stage}/${d.status}${d.dueAt != null ? ' • ${formatIso(d.dueAt)}' : ''}${d.value != null ? ' • value=${d.value}' : ''}'),
                    leading: const Icon(Icons.work_outline),
                    onTap: () => context.push('/deals/${d.dealId}'),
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

Future<void> _openCreateDialog(BuildContext context, WidgetRef ref) async {
  final formKey = GlobalKey<FormState>();
  final idCtrl = TextEditingController();
  final titleCtrl = TextEditingController();
  final stageCtrl = TextEditingController();
  final statusCtrl = TextEditingController();
  final dueAtCtrl = TextEditingController();
  final valueCtrl = TextEditingController();
  final contactIdCtrl = TextEditingController();

  Future<void> submit() async {
    if (!formKey.currentState!.validate()) return;
    final cfg = ref.read(configProvider);
    final token = ref.read(idTokenProvider);
    if (cfg == null || token == null) return;
    final payload = <String, dynamic>{
      if (idCtrl.text.trim().isNotEmpty) 'dealId': idCtrl.text.trim(),
      'title': titleCtrl.text.trim(),
      'stage': stageCtrl.text.trim(),
      'status': statusCtrl.text.trim(),
      if (dueAtCtrl.text.trim().isNotEmpty) 'dueAt': dueAtCtrl.text.trim(),
      if (valueCtrl.text.trim().isNotEmpty) 'value': num.tryParse(valueCtrl.text.trim()),
      if (contactIdCtrl.text.trim().isNotEmpty) 'contactId': contactIdCtrl.text.trim(),
    };
    final res = await http.post(
      Uri.parse('${cfg.apiUrl}/deals'),
      headers: {
        'Authorization': 'Bearer $token',
        'Content-Type': 'application/json',
      },
      body: jsonEncode(payload),
    );
    if (res.statusCode == 201) {
      ref.invalidate(dealsProvider);
      if (context.mounted) Navigator.of(context).pop();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Deal created')));
      }
    } else {
      if (context.mounted) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(
            title: const Text('Error'),
            content: Text('Failed: ${res.statusCode}\n${res.body}'),
          ),
        );
      }
    }
  }

  await showDialog(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Create Deal'),
      content: SizedBox(
        width: 480,
        child: Form(
          key: formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: idCtrl,
                  decoration: const InputDecoration(labelText: 'dealId (optional, unique)'),
                ),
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
                TextFormField(
                  controller: contactIdCtrl,
                  decoration: const InputDecoration(labelText: 'contactId (optional)'),
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        FilledButton(onPressed: submit, child: const Text('Create')),
      ],
    ),
  );
}


