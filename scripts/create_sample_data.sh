#!/bin/bash
# Makes 10 full lobbies, and 5 almost full lobbies, makes 3 lobbies with only one player.

for (( i=0; i<10; i++ ));
do
  ./scripts/utils/make_and_fill_lobby.sh 7 > /dev/null
done

for (( i=0; i<5; i++ ));
do
  ./scripts/utils/make_and_fill_lobby.sh 6 > /dev/null
done

for (( i=0; i<3; i++ ));
do
  ./scripts/utils/make_and_fill_lobby.sh 0 > /dev/null
done
