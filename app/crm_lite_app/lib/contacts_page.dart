import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:crm_lite_app/main.dart';
import 'package:go_router/go_router.dart';

class Contact {
  final String contactId;
  final String name;
  final String email;
  final String phone;
  Contact({required this.contactId, required this.name, required this.email, required this.phone});
  factory Contact.fromJson(Map<String, dynamic> j) => Contact(
        contactId: j['contactId'] ?? '',
        name: j['name'] ?? '',
        email: j['email'] ?? '',
        phone: j['phone'] ?? '',
      );
}

final contactsProvider = FutureProvider<List<Contact>>((ref) async {
  final cfg = ref.read(configProvider);
  final token = ref.read(idTokenProvider);
  if (cfg == null || token == null) return [];
  final res = await http.get(Uri.parse('${cfg.apiUrl}/contacts'), headers: {
    'Authorization': 'Bearer $token',
  });
  if (res.statusCode != 200) {
    throw Exception('Failed to load contacts: ${res.statusCode} ${res.body}');
  }
  final json = jsonDecode(res.body) as Map<String, dynamic>;
  final items = (json['items'] as List?) ?? [];
  return items.map((e) => Contact.fromJson(e as Map<String, dynamic>)).toList();
});

class ContactsPage extends ConsumerWidget {
  const ContactsPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contacts = ref.watch(contactsProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Contacts'),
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
      body: contacts.when(
        data: (list) => ListView.builder(
          itemCount: list.length,
          itemBuilder: (_, i) {
            final c = list[i];
            return Card(
              child: ListTile(
                title: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text('${c.email}  •  ${c.phone}'),
                leading: const Icon(Icons.person_outline),
                onTap: () => context.push('/contacts/${c.contactId}'),
              ),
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

Future<void> _openCreateDialog(BuildContext context, WidgetRef ref) async {
  final formKey = GlobalKey<FormState>();
  final nameCtrl = TextEditingController();
  final emailCtrl = TextEditingController();
  final phoneCtrl = TextEditingController();
  final idCtrl = TextEditingController();

  Future<void> submit() async {
    if (!formKey.currentState!.validate()) return;
    final cfg = ref.read(configProvider);
    final token = ref.read(idTokenProvider);
    if (cfg == null || token == null) return;
    final payload = {
      'contactId': idCtrl.text.trim(),
      'name': nameCtrl.text.trim(),
      'email': emailCtrl.text.trim(),
      'phone': phoneCtrl.text.trim(),
      'tags': <String>[],
    };
    final res = await http.post(
      Uri.parse('${cfg.apiUrl}/contacts'),
      headers: {
        'Authorization': 'Bearer $token',
        'Content-Type': 'application/json',
      },
      body: jsonEncode(payload),
    );
    if (res.statusCode == 201) {
      // Refresh list
      ref.invalidate(contactsProvider);
      if (context.mounted) Navigator.of(context).pop();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Contact created')),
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
      title: const Text('Create Contact'),
      content: SizedBox(
        width: 420,
        child: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: idCtrl,
                decoration: const InputDecoration(labelText: 'contactId (unique)'),
                validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
              ),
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
        FilledButton(onPressed: submit, child: const Text('Create')),
      ],
    ),
  );
}


