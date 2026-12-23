"""Test links shown at startup with --network, without opening a network port."""
import unittest
from unittest.mock import patch

from config.server import phone_links


class PhoneLinkTests(unittest.TestCase):
    @patch('config.server.socket.getaddrinfo')
    def test_only_private_addresses_with_actual_port(self, resolve):
        ips = ['127.0.0.1', '169.254.1.2', '192.168.1.24', '10.0.0.12',
               '192.168.1.24', '172.16.0.1', '172.32.0.1', '203.0.113.10']
        resolve.return_value = [(None, None, None, None, (ip, 0)) for ip in ips]
        self.assertEqual(phone_links(9123), [
            'http://10.0.0.12:9123', 'http://172.16.0.1:9123', 'http://192.168.1.24:9123'
        ])

    @patch('config.server.socket.getaddrinfo', side_effect=OSError)
    def test_lookup_failure_allows_manual_address(self, resolve):
        self.assertEqual(phone_links(8765), [])
