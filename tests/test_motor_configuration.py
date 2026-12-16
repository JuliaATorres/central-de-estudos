import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend_estudos_v02 import Settings, invoke_engine


class MotorConfigurationTest(unittest.TestCase):
    def test_private_drive_path_is_forwarded_only_for_supported_commands(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            creds = directory/'private credentials.json'
            settings = Settings(directory/'motor.py', directory, 'a'*32, creds)
            with patch.dict(os.environ, {'CENTRAL_API_TOKEN':'secret-token'}):
                with patch('backend_estudos_v02.subprocess.run',
                           return_value=subprocess.CompletedProcess([],0,json.dumps({'id':'synthetic'}),'')) as launch:
                    result = invoke_engine(settings,['upload','synthetic.pdf'],'job','owner')
                    command = launch.call_args.args[0]
                    self.assertEqual(command[-2:],['--drive-credentials',str(creds)])
                    self.assertNotIn('CENTRAL_API_TOKEN',launch.call_args.kwargs['env'])
                    self.assertEqual(result['status'],'completed')
                    invoke_engine(settings,['gerar'],'job','owner')
                    self.assertNotIn('--drive-credentials',launch.call_args.args[0])
