import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:universal_html/html.dart' as html;
import 'package:flutter/services.dart' show rootBundle;
import 'contacts_page.dart';
import 'contact_details_page.dart';
import 'deals_page.dart';
import 'deal_details_page.dart';
import 'files_page.dart';
import 'activities_page.dart';

// Simple config holder loaded from /config and environment-like file for dev
class AppConfig {
  final String apiUrl;
  final String clientId;
  final String hostedUi;
  const AppConfig({required this.apiUrl, required this.clientId, required this.hostedUi});
}

final configProvider = StateProvider<AppConfig?>((ref) => null);
final idTokenProvider = StateProvider<String?>((ref) => null);

String formatIso(String? iso) {
  if (iso == null || iso.isEmpty) return '-';
  try {
    final dt = DateTime.parse(iso).toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${dt.year}-${two(dt.month)}-${two(dt.day)} ${two(dt.hour)}:${two(dt.minute)}';
  } catch (_) {
    return iso;
  }
}

Map<String, dynamic> _decodePayload(String jwt) {
  final parts = jwt.split('.');
  if (parts.length < 2) return {};
  final payload = base64Url.normalize(parts[1]);
  return jsonDecode(utf8.decode(base64Url.decode(payload))) as Map<String, dynamic>;
}

bool _isExpired(String jwt) {
  try {
    final payload = _decodePayload(jwt);
    final exp = payload['exp'];
    if (exp is int) {
      final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
      return now >= exp;
    }
  } catch (_) {}
  return true;
}

Future<void> loadConfig(WidgetRef ref) async {
  // Single source of truth for MVP: Flutter asset file (works local and web)
  try {
    final src = await rootBundle.loadString('assets/config.example.json');
    final j = jsonDecode(src);
    ref.read(configProvider.notifier).state = AppConfig(
      apiUrl: j['apiUrl'],
      clientId: j['clientId'],
      hostedUi: j['hostedUi'],
    );
    return;
  } catch (_) {}
}

void main() {
  // Handle Hosted UI callback early to avoid router assertion on '/callback'
  final path = html.window.location.pathname;
  if (path == '/callback') {
    final hash = html.window.location.hash; // #id_token=...&
    try {
      final params = Uri.splitQueryString(hash.startsWith('#') ? hash.substring(1) : hash);
      final idToken = params['id_token'];
      if (idToken != null && idToken.isNotEmpty) {
        //html.window.localStorage['id_token'] = idToken;
        html.window.sessionStorage['id_token'] = idToken;
      }
    } catch (_) {}
    // Replace URL to home before app boots to keep router in a valid state
    html.window.history.replaceState(null, 'CRM Lite', '/');
  }
  runApp(const ProviderScope(child: MyApp()));
}

class MyApp extends ConsumerWidget {
  const MyApp({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final brand = const Color(0xFF043168);
    final scheme = ColorScheme.fromSeed(seedColor: brand, primary: brand, brightness: Brightness.light);
    return MaterialApp.router(
      title: 'CRM Lite',
      theme: ThemeData(
        colorScheme: scheme,
        useMaterial3: true,
        scaffoldBackgroundColor: Colors.white,
        appBarTheme: AppBarTheme(backgroundColor: brand, foregroundColor: Colors.white),
        floatingActionButtonTheme: FloatingActionButtonThemeData(
          backgroundColor: brand,
          foregroundColor: Colors.white,
        ),
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            backgroundColor: brand,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
            minimumSize: const Size(200, 56),
            textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
        textButtonTheme: TextButtonThemeData(
          style: TextButton.styleFrom(foregroundColor: brand),
        ),
        cardTheme: const CardTheme(
          margin: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          elevation: 5,
          color: Colors.white,
        ),
        dialogTheme: const DialogTheme(surfaceTintColor: Colors.white, backgroundColor: Colors.white),
      ),
      routerConfig: _router(ref),
    );
  }
}

GoRouter _router(WidgetRef ref) => GoRouter(
      routes: [
        GoRoute(
          path: '/',
          pageBuilder: (ctx, s) {
            // Custom left-to-right transition for Home
            return CustomTransitionPage(
              key: s.pageKey,
              child: const HomePage(),
              transitionsBuilder: (context, animation, secondaryAnimation, child) {
                final offsetTween = Tween<Offset>(begin: const Offset(-1, 0), end: Offset.zero);
                return SlideTransition(position: animation.drive(offsetTween), child: child);
              },
            );
          },
        ),
        GoRoute(
          path: '/contacts',
          builder: (ctx, s) => const ContactsPage(),
        ),
        GoRoute(
          path: '/contacts/:id',
          builder: (ctx, s) => ContactDetailsPage(contactId: s.pathParameters['id']!),
        ),
        GoRoute(
          path: '/callback',
          builder: (ctx, s) => const CallbackPage(),
        ),
        GoRoute(
          path: '/deals',
          builder: (ctx, s) => const DealsPage(),
        ),
        GoRoute(
          path: '/deals/:id',
          builder: (ctx, s) => DealDetailsPage(dealId: s.pathParameters['id']!),
        ),
        GoRoute(
          path: '/files',
          builder: (ctx, s) => const FilesPage(),
        ),
        GoRoute(
          path: '/activities',
          builder: (ctx, s) => const ActivitiesPage(),
        ),
      ],
    );

class HomePage extends ConsumerStatefulWidget {
  const HomePage({super.key});
  @override
  ConsumerState<HomePage> createState() => _HomePageState();
}

class _HomePageState extends ConsumerState<HomePage> {
  @override
  void initState() {
    super.initState();
    loadConfig(ref);
    // Load id_token persisted during early callback processing
    final stored = html.window.sessionStorage['id_token'];
    if (stored != null && stored.isNotEmpty && !_isExpired(stored)) {
      // Defer provider write to after first frame to avoid modifying during build
      WidgetsBinding.instance.addPostFrameCallback((_) {
        ref.read(idTokenProvider.notifier).state = stored;
      });
    } else {
      html.window.sessionStorage.remove('id_token');
    }
  }

  @override
  Widget build(BuildContext context) {
    final cfg = ref.watch(configProvider);
    final token = ref.watch(idTokenProvider);
    final brand = Theme.of(context).colorScheme.primary;
    return Scaffold(
      appBar: AppBar(title: const Text('CRM Lite')),
      backgroundColor: Colors.white,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Material(
            borderRadius: BorderRadius.circular(12),
            color: Colors.transparent,
            elevation: 5,
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
              decoration: BoxDecoration(color: brand, borderRadius: BorderRadius.circular(12)),
              child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('CRM‑Lite', style: TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.bold)),
                SizedBox(height: 8),
                Text('A compact CRM on AWS (Cognito, API Gateway + Lambda, DynamoDB, S3) with a Flutter Web frontend. Secure, fast, and simple to extend.\n\nLogin is required to access all features.', style: TextStyle(color: Colors.white)),
              ]),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            margin: EdgeInsets.zero,
            color: Colors.white,
            elevation: 5,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Environment', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Text('API URL: ${cfg?.apiUrl ?? '-'}'),
                Text('Token: ${token != null ? token.substring(0, 16) + '…' : '-'}'),
              ]),
            ),
          ),
          const SizedBox(height: 32),
          Wrap(spacing: 16, runSpacing: 16, children: [
              ElevatedButton(
                onPressed: (cfg == null)
                    ? null
                    : () {
                        final uri = Uri.parse('${cfg.hostedUi}/oauth2/authorize').replace(queryParameters: {
                          'client_id': cfg.clientId,
                          'redirect_uri': Uri.parse('${html.window.location.origin}/callback').toString(),
                          'response_type': 'token',
                          'scope': 'openid email profile',
                          'prompt': 'login',
                        });
                        html.window.location.assign(uri.toString());
                      },
                child: const Text('Login (Hosted UI)'),
               ),
              ElevatedButton(
                onPressed: (token == null)
                    ? null
                    : () {
                        html.window.sessionStorage.remove('id_token');
                        ref.read(idTokenProvider.notifier).state = null;
                      },
                child: const Text('Logout'),
              ),
              ElevatedButton(
                onPressed: (cfg == null)
                    ? null
                    : () async {
                        final r = await http.get(Uri.parse('${cfg.apiUrl}/health'), headers: {
                          if (token != null) 'Authorization': 'Bearer $token',
                        });
                        showDialog(
                            context: context,
                            builder: (_) => AlertDialog(title: const Text('Health'), content: Text(r.body)));
                      },
                child: const Text('Call /health'),
              ),
              ElevatedButton(
                onPressed: (token == null)
                    ? null
                    : () => context.go('/contacts'),
                child: const Text('Contacts'),
              ),
              ElevatedButton(
                onPressed: (token == null)
                    ? null
                    : () => context.go('/deals'),
                child: const Text('Deals'),
              ),
              ElevatedButton(
                onPressed: (token == null)
                    ? null
                    : () => context.go('/files'),
                child: const Text('Files'),
              ),
              ElevatedButton(
                onPressed: (token == null)
                    ? null
                    : () => context.go('/activities'),
                child: const Text('Activities'),
              ),
          ]),
        ]),
      ),
    );
  }
}

class CallbackPage extends ConsumerWidget {
  const CallbackPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Redundant: normally handled before app boot; keep fallback for safety
    final hash = html.window.location.hash;
    final params = Uri.splitQueryString(hash.startsWith('#') ? hash.substring(1) : hash);
    final idToken = params['id_token'];
    if (idToken != null && idToken.isNotEmpty) {
      ref.read(idTokenProvider.notifier).state = idToken;
      //html.window.localStorage['id_token'] = idToken;
      html.window.sessionStorage['id_token'] = idToken;
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Callback')),
      body: Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('Login complete'),
          const SizedBox(height: 12),
          ElevatedButton(
            onPressed: () => context.go('/'),
            child: const Text('Go Home'),
          ),
        ]),
      ),
    );
  }
}


