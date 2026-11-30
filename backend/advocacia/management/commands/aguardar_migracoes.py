"""Barreira de inicialização: pods da API aguardam o Job de migração."""
from time import monotonic, sleep

from django.core.management.base import BaseCommand, CommandError
from django.db import OperationalError, connection
from django.db.migrations.executor import MigrationExecutor


class Command(BaseCommand):
    help = 'Aguarda o banco e a conclusão das migrações sem executar escritas.'

    def add_arguments(self, parser):
        parser.add_argument('--timeout', type=int, default=180)

    def handle(self, *args, **options):
        deadline = monotonic() + options['timeout']
        while monotonic() < deadline:
            try:
                executor = MigrationExecutor(connection)
                if not executor.migration_plan(executor.loader.graph.leaf_nodes()):
                    self.stdout.write('Banco e migrações prontos.')
                    return
            except OperationalError:
                connection.close()
            sleep(2)
        raise CommandError('Tempo esgotado aguardando o Job de migrações.')
