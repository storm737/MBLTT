<?php
/**
 * MB LTT — contact form handler.
 * Receives a POST from the contact form and mails it to the office.
 * Requires PHP hosting with mail() available (standard on cPanel/Plesk).
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

const MAIL_TO      = 'milan.bojcic@mbltt.rs';
// Must be an address on your own domain or the mail will fail SPF/DMARC checks
// and land in spam. The visitor's address goes in Reply-To instead.
const MAIL_FROM    = 'no-reply@mbltt.rs';
const MAIL_SUBJECT = 'Novi upit sa sajta mbltt.rs';

function fail(string $message, int $code = 400): never {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail('Method not allowed', 405);
}

// Honeypot: real users never see this field, bots fill everything in.
if (trim((string)($_POST['company_website'] ?? '')) !== '') {
    // Pretend success so the bot does not retry.
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

$clean = static function (string $key, int $max = 500): string {
    $value = trim((string)($_POST[$key] ?? ''));
    // Strip CR/LF so nothing can be injected into the mail headers.
    $value = str_replace(["\r", "\n", "%0a", "%0d"], ' ', $value);
    return mb_substr($value, 0, $max);
};

$name  = $clean('name', 120);
$phone = $clean('phone', 60);
$email = $clean('email', 160);
$message = trim((string)($_POST['message'] ?? ''));
$message = mb_substr($message, 0, 4000);

if ($name === '' || $phone === '') {
    fail('Ime i broj telefona su obavezni.');
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fail('Neispravna imejl adresa.');
}

$body = "Novi upit sa sajta mbltt.rs\n\n"
      . "Ime i prezime: {$name}\n"
      . "Telefon: {$phone}\n"
      . "Imejl: " . ($email !== '' ? $email : '(nije uneto)') . "\n"
      . "Jezik strane: " . $clean('lang', 5) . "\n\n"
      . "Poruka:\n" . ($message !== '' ? $message : '(nije uneto)') . "\n\n"
      . "---\n"
      . 'Poslato: ' . date('d.m.Y. H:i') . "\n"
      . 'IP: ' . ($_SERVER['REMOTE_ADDR'] ?? 'n/a') . "\n";

$headers = [
    'From: MB LTT sajt <' . MAIL_FROM . '>',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'X-Mailer: PHP/' . phpversion(),
];
if ($email !== '') {
    $headers[] = 'Reply-To: ' . $email;
}

// Encode the subject so Serbian characters survive.
$subject = '=?UTF-8?B?' . base64_encode(MAIL_SUBJECT) . '?=';

$sent = @mail(MAIL_TO, $subject, $body, implode("\r\n", $headers), '-f' . MAIL_FROM);

if (!$sent) {
    fail('Slanje nije uspelo. Pokušajte ponovo ili nam pišite direktno.', 500);
}

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
