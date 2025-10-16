import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:crm_lite_app/contacts_page.dart';
import 'package:go_router/go_router.dart';

final contactDetailsProvider = FutureProvider.family<Map<String, dynamic>, String>((ref, contactId) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) throw Exception('Not authenticated');
  final res = await http.get(Uri.parse('${cfg.apiUrl}/contacts/$contactId'), headers: {
    'Authorization': 'Bearer $token',
  });
  if (res.statusCode != 200) {
    throw Exception('Failed: ${res.statusCode} ${res.body}');
  }
  return jsonDecode(res.body) as Map<String, dynamic>;
});

class ContactDetailsPage extends ConsumerWidget {
  final String contactId;
  const ContactDetailsPage({super.key, required this.contactId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final details = ref.watch(contactDetailsProvider(contactId));
    return Scaffold(
      appBar: AppBar(
        title: Text('Contact $contactId'),
        actions: [
          IconButton(
            tooltip: 'Edit',
            onPressed: () async {
              final current = details.asData?.value;
              if (current == null) return;
              await _openEditDialog(context, ref, contactId, current);
            },
            icon: const Icon(Icons.edit_outlined),
          ),
          IconButton(
            tooltip: 'Delete',
            onPressed: () async {
              await _confirmDelete(context, ref, contactId);
            },
            icon: const Icon(Icons.delete_outline),
          ),
        ],
      ),
      body: details.when(
        data: (j) => Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _kv('Name', j['name']),
            _kv('Email', j['email']),
            _kv('Phone', j['phone']),
            const Divider(),
            _kv('Tags', (j['tags'] as List?)?.join(', ') ?? ''),
            _kv('Version', '${j['version']}'),
            _kv('CreatedAt', formatIso(j['createdAt'] as String?)),
            _kv('UpdatedAt', formatIso(j['updatedAt'] as String?)),
            _kv('RequestId', j['requestId']),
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

Future<void> _reload(WidgetRef ref, String contactId) async {
  await ref.refresh(contactDetailsProvider(contactId).future);
}

Future<void> _openEditDialog(
  BuildContext context,
  WidgetRef ref,
  String contactId,
  Map<String, dynamic> current,
) async {
  final formKey = GlobalKey<FormState>();
  final nameCtrl = TextEditingController(text: current['name'] ?? '');
  final emailCtrl = TextEditingController(text: current['email'] ?? '');
  final phoneCtrl = TextEditingController(text: current['phone'] ?? '');
  final int version = (current['version'] as int?) ?? 1;

  Future<void> submit() async {
    if (!formKey.currentState!.validate()) return;
    final cfg = ref.read(configProvider);
    final token = ref.read(idTokenProvider);
    if (cfg == null || token == null) return;
    final payload = {
      'name': nameCtrl.text.trim(),
      'email': emailCtrl.text.trim(),
      'phone': phoneCtrl.text.trim(),
      'version': version,
    };
    final res = await http.put(
      Uri.parse('${cfg.apiUrl}/contacts/$contactId'),
      headers: {
        'Authorization': 'Bearer $token',
        'Content-Type': 'application/json',
      },
      body: jsonEncode(payload),
    );
    if (res.statusCode == 200) {
      await _reload(ref, contactId);
      if (context.mounted) Navigator.of(context).pop();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Contact updated')),
        );
      }
    } else if (res.statusCode == 412) {
      if (context.mounted) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(
            title: const Text('Out of date'),
            content: const Text('This contact was modified by someone else. Reload details and try again.'),
            actions: [
              TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Close')),
              FilledButton(
                onPressed: () async {
                  Navigator.of(context).pop();
                  await _reload(ref, contactId);
                },
                child: const Text('Reload'),
              ),
            ],
          ),
        );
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
      title: const Text('Edit Contact'),
      content: SizedBox(
        width: 420,
        child: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'name'),
                validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
              ),
              TextFormField(
                controller: emailCtrl,
                decoration: const InputDecoration(labelText: 'email'),
                validator: (v) {
                  final s = v?.trim() ?? '';
                  return s.contains('@') ? null : 'Invalid email';
                },
              ),
              TextFormField(
                controller: phoneCtrl,
                decoration: const InputDecoration(labelText: 'phone (optional)'),
              ),
            ],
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

Future<void> _confirmDelete(BuildContext context, WidgetRef ref, String contactId) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Delete Contact'),
      content: Text('Are you sure you want to delete $contactId?'),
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
    Uri.parse('${cfg.apiUrl}/contacts/$contactId'),
    headers: {'Authorization': 'Bearer $token'},
  );
  if (res.statusCode == 204 || res.statusCode == 200) {
    // Invalidate contacts list so when we go back it refreshes
    ref.invalidate(contactsProvider);
    if (context.mounted) {
      context.go('/contacts');
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Contact deleted')),
      );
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


